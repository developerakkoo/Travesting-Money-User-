import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, timer, throwError, BehaviorSubject, firstValueFrom } from 'rxjs';
import { map, switchMap, takeWhile, timeout, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

type ApiOk<T> = { success: true; data: T };
type ApiErr   = { success: false; error: any };
type ApiResp<T> = ApiOk<T> | ApiErr;

export interface InitiateSessionRequest {
  '@entity'?: string; // defaults on server
  flow: 'signin' | 'signup';
  doc_types: string[];
  redirect_url: string;
  consent_expiry?: number; // 10-digit epoch seconds
  options?: {
    pinless?: boolean;            // signin only
    usernameless?: boolean;       // signup only
    verified_mobile?: string;     // signup only
    verification_method?: string[]; // signup only
  };
}

export interface InitiateSessionResponse {
  // Your server forwards Sandbox response; keep it flexible:
  data?: any;
  url?: string;
  redirect_url?: string;
  [k: string]: any;
}

export interface SessionStatusResponse {
  data?: any;
  status?: string;
  [k: string]: any;
}

export interface FetchDocumentResponse {
  data?: {
    files?: Array<{
      ['@entity']?: string;
      url: string;            // presigned URL (expires)
      size?: number;
      metadata?: Record<string, any>;
    }>;
  };
  [k: string]: any;
}

export interface CreateOrderResponse {
  status: number;
  data: {
    id: string;          // razorpay order id
    amount: number;      // IN PAISE
    currency: string;    // 'INR'
    receipt?: string;
    [k: string]: any;
  };
  message: string;
}

// Legacy interfaces for backward compatibility
export interface DigiLockerAuthResponse {
  code: number;
  timestamp: number;
  access_token: string;
  data: {
    access_token: string;
  };
  transaction_id: string;
}

export interface DigiLockerSessionResponse {
  code: number;
  timestamp: number;
  data: {
    "@entity": string;
    authorization_url: string;
    session_id: string;
  };
  transaction_id: string;
}

export interface DigiLockerSessionStatus {
  code: number;
  timestamp: number;
  data: {
    "@entity": string;
    status: string;
    documents_consented: string[];
    id: string;
    created_at: number;
    updated_at: number;
  };
  transaction_id: string;
}

export interface AadhaarDocument {
  code: number;
  timestamp: number;
  data: {
    files: Array<{
      "@entity": string;
      url: string;
      size: number;
      metadata: {
        ContentType: string;
        issuer_id: string;
        issuer: string;
        LastModified: string;
        description: string;
      };
    }>;
  };
  transaction_id: string;
}

@Injectable({ providedIn: 'root' })
export class DigiLockerService {
  private http = inject(HttpClient);
  private base = `${environment.digilocker.baseUrl}/api/kyc/digilocker`;
  private accessToken: string | null = null;
  private sessionStatus$ = new BehaviorSubject<DigiLockerSessionStatus | null>(null);

  constructor() {}

  /** Optional: hit your /authenticate to check connectivity / fetch token (for debugging) */
  authenticate(): Observable<ApiResp<{ token: string }>> {
    return this.http.post<ApiResp<{ token: string }>>(`${this.base}/authenticate`, {});
  }

  /** Start DigiLocker session → returns consent URL (open it in same tab or new tab) */
  initiateSession(body: InitiateSessionRequest): Observable<ApiResp<InitiateSessionResponse>> {
    return this.http.post<ApiResp<InitiateSessionResponse>>(`${this.base}/sessions/init`, body);
  }

  /** Get session status (typically polled until ready) */
  getSessionStatus(sessionId: string): Observable<ApiResp<SessionStatusResponse>> {
    return this.http.get<ApiResp<SessionStatusResponse>>(
      `${this.base}/sessions/${encodeURIComponent(sessionId)}/status`
    );
  }

  /** Poll session status until ready (flexible predicate + timeout) */
  pollSessionStatus(
    sessionId: string,
    opts: { intervalMs?: number; timeoutMs?: number } = {}
  ): Observable<ApiResp<SessionStatusResponse>> {
    const intervalMs = opts.intervalMs ?? 3000;
    const timeoutMs  = opts.timeoutMs  ?? 2 * 60 * 1000; // 2 min

    // emits immediately, then every {intervalMs} ms; switchMap issues the GET each tick
    // stop when the API payload indicates completed/ready
    return timer(0, intervalMs).pipe(
      switchMap(() => this.getSessionStatus(sessionId)),
      takeWhile((resp) => {
        if (resp.success !== true) return true; // keep polling on non-200
        const payload = (resp as ApiOk<SessionStatusResponse>).data;
        const status  = (payload?.data?.status ?? payload?.status ?? '').toString().toLowerCase();
        // Stop when we detect a terminal/ready-ish status; adjust if your payload differs
        const done = ['succeeded', 'success', 'completed', 'ready'].includes(status);
        return !done; // keep while NOT done
      }, true), // include the last (done) emission
      timeout({ each: timeoutMs }),
      catchError(err => throwError(() => err))
    );
  }

  /** Fetch document (e.g., 'aadhaar', 'pan'). Your server returns presigned file URL. */
  fetchDocument(sessionId: string, docType: string): Observable<ApiResp<FetchDocumentResponse>> {
    return this.http.get<ApiResp<FetchDocumentResponse>>(
      `${this.base}/sessions/${encodeURIComponent(sessionId)}/documents/${encodeURIComponent(docType)}`
    );
  }

  /**
   * Create Razorpay Order via your backend.
   * NOTE: Razorpay expects **amount in paise** (₹500 → 50000). Convert if you pass rupees.
   */
  initiatePayment(amountInRupees: number): Observable<CreateOrderResponse> {
    const amountPaise = Math.round(Number(amountInRupees) * 100);
    return this.http.post<CreateOrderResponse>(`${this.base}/payment/initiate`, {
      amount: amountPaise,
    });
  }

  /** Small helper to extract a consent URL from various shapes your server might return */
  extractConsentUrl(initResp: ApiResp<InitiateSessionResponse>): string | null {
    if (!initResp || initResp.success !== true) return null;
    const d = initResp.data;
    
    // Handle the nested structure from your backend
    if (d?.data?.data?.authorization_url) {
      return d.data.data.authorization_url;
    }
    
    // Handle other possible structures
    return d?.data?.authorization_url || d?.data?.url || d?.url || d?.redirect_url || null;
  }

  // Legacy methods for backward compatibility
  async authenticateLegacy(): Promise<string> {
    const headers = {
      'accept': 'application/json',
      'x-api-key': environment.digilocker.apiKey,
      'x-api-secret': environment.digilocker.apiSecret,
      'x-api-version': environment.digilocker.apiVersion
    };

    try {
      const response = await firstValueFrom(this.http.post<DigiLockerAuthResponse>(
        `${environment.digilocker.baseUrl}/authenticate`,
        null,
        { headers }
      ));

      if (response && response.code === 200) {
        this.accessToken = response.access_token;
        return this.accessToken;
      } else {
        throw new Error('Authentication failed: Invalid response code');
      }
    } catch (error) {
      console.error('DigiLocker authentication failed:', error);
      throw new Error('Failed to authenticate with DigiLocker');
    }
  }

  async initiateSessionLegacy(customRedirectUrl?: string): Promise<{ sessionId: string; authorizationUrl: string }> {
    const token = await this.authenticateLegacy();
    
    const headers = {
      'accept': 'application/json',
      'content-type': 'application/json',
      'authorization': token,
      'x-api-key': environment.digilocker.apiKey
    };

    const redirectUrl = customRedirectUrl || environment.digilocker.redirectUrl;

    const body = {
      "@entity": "in.co.sandbox.kyc.digilocker.session.request",
      "flow": "signin",
      "doc_types": ["aadhaar"],
      "redirect_url": redirectUrl
    };

    try {
      const response = await firstValueFrom(this.http.post<DigiLockerSessionResponse>(
        `${environment.digilocker.baseUrl}/kyc/digilocker/sessions/init`,
        body,
        { headers }
      ));

      if (response && response.code === 200 && response.data) {
        return {
          sessionId: response.data.session_id,
          authorizationUrl: response.data.authorization_url
        };
      } else {
        throw new Error('Session initiation failed: Invalid response code or missing data');
      }
    } catch (error) {
      console.error('Failed to initiate DigiLocker session:', error);
      throw new Error('Failed to initiate verification session');
    }
  }

  async checkSessionStatusLegacy(sessionId: string): Promise<DigiLockerSessionStatus> {
    const token = await this.authenticateLegacy();
    
    const headers = {
      'accept': 'application/json',
      'authorization': token,
      'x-api-key': environment.digilocker.apiKey
    };

    try {
      const response = await firstValueFrom(this.http.get<DigiLockerSessionStatus>(
        `${environment.digilocker.baseUrl}/kyc/digilocker/sessions/${sessionId}/status`,
        { headers }
      ));

      if (response && response.code === 200) {
        this.sessionStatus$.next(response);
        return response;
      } else {
        throw new Error('Status check failed: Invalid response code');
      }
    } catch (error) {
      console.error('Failed to check session status:', error);
      throw new Error('Failed to check verification status');
    }
  }

  async fetchAadhaarDocumentLegacy(sessionId: string): Promise<AadhaarDocument> {
    const token = await this.authenticateLegacy();
    
    const headers = {
      'accept': 'application/json',
      'x-api-key': environment.digilocker.apiKey,
      'authorization': token
    };

    try {
      const response = await firstValueFrom(this.http.get<AadhaarDocument>(
        `${environment.digilocker.baseUrl}/kyc/digilocker/sessions/${sessionId}/documents/aadhaar`,
        { headers }
      ));

      if (response && response.code === 200) {
        return response;
      } else {
        throw new Error('Document fetch failed: Invalid response code');
      }
    } catch (error) {
      console.error('Failed to fetch Aadhaar document:', error);
      throw new Error('Failed to fetch Aadhaar details');
    }
  }

  // Step 5: Fetch XML content through backend proxy
  async fetchXMLContent(fileUrl: string): Promise<string> {
    const token = await this.authenticateLegacy();
    
    const headers = {
      'accept': 'application/json',
      'content-type': 'application/json',
      'authorization': token,
      'x-api-key': environment.digilocker.apiKey
    };

    const body = {
      fileUrl: fileUrl
    };

    try {
      const response = await firstValueFrom(this.http.post<{ content: string }>(
        `${environment.digilocker.baseUrl}/fetch-xml`,
        body,
        { headers }
      ));

      if (response && response.content) {
        return response.content;
      } else {
        throw new Error('Failed to fetch XML content: No content received');
      }
    } catch (error) {
      console.error('Failed to fetch XML content:', error);
      throw new Error(`Failed to fetch XML content: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // Get session status observable
  getSessionStatusLegacy(): Observable<DigiLockerSessionStatus | null> {
    return this.sessionStatus$.asObservable();
  }

  // Poll session status (legacy)
  pollSessionStatusLegacy(sessionId: string, interval: number = 5000): Observable<DigiLockerSessionStatus> {
    return new Observable(observer => {
      const poll = async () => {
        try {
          const status = await this.checkSessionStatusLegacy(sessionId);
          observer.next(status);
          
          if (status.data?.status === 'COMPLETED' || status.data?.status === 'FAILED' || status.data?.status === 'succeeded' || status.data?.status === 'failed') {
            observer.complete();
          } else {
            setTimeout(poll, interval);
          }
        } catch (error) {
          observer.error(error);
        }
      };
      
      poll();
    });
  }

  // Clear access token
  clearAccessToken(): void {
    this.accessToken = null;
  }
}
