import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { PdfGenerationService, ServiceDetails, PaymentDetails } from './pdf-generation.service';
import { UserProfile } from './user-management.service';

export interface AgreementUploadResponse {
  success: boolean;
  data: {
    viewUrl: string;
    downloadUrl: string;
    fileName: string;
  };
}

export interface AgreementData {
  viewUrl?: string;
  downloadUrl?: string;
  fileName?: string;
  generatedDate: Date;
  serviceId: string;
  paymentId?: string;
  orderId?: string;
  envelopeId?: string;
  signingStatus?: 'pending' | 'signed';
  actionUrl?: string;
  signedAt?: Date;
}

interface SignSendApiResponse {
  success: boolean;
  error?: string;
  data?: {
    envelopeId: string;
    message?: string;
    recipients?: Array<{
      actionUrl?: string;
      email?: string;
      status?: string;
    }>;
    [key: string]: unknown;
  };
}

interface CompleteEnvelopeResponse {
  success: boolean;
  pending?: boolean;
  status?: string;
  data?: {
    viewUrl: string;
    downloadUrl: string;
    fileName: string;
    envelopeId: string;
  };
}

@Injectable({
  providedIn: 'root'
})
export class AgreementService {
  private pollTimers = new Map<string, ReturnType<typeof setInterval>>();

  constructor(
    private http: HttpClient,
    private pdfGenerationService: PdfGenerationService
  ) { }

  /**
   * Upload agreement PDF to server (legacy disk upload)
   */
  uploadAgreementPDF(pdfData: Uint8Array, userId: string, serviceId: string): Observable<AgreementUploadResponse> {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(pdfData)], { type: 'application/pdf' });
    formData.append('pdf', blob, `agreement_${userId}_${serviceId}.pdf`);
    formData.append('userId', userId);
    formData.append('serviceId', serviceId);

    const url = environment.production
      ? `${environment.apiUrl}/api/agreements/upload`
      : '/api/agreements/upload';

    return this.http.post<AgreementUploadResponse>(url, formData);
  }

  /**
   * Send PDF to Sign Secure (create envelope → S3 → send)
   */
  private signAgreementPDF(
    pdfData: Uint8Array,
    userProfile: UserProfile,
    serviceDetails: ServiceDetails,
    paymentDetails: PaymentDetails
  ): Observable<SignSendApiResponse> {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(pdfData)], { type: 'application/pdf' });
    formData.append('pdf', blob, `agreement_${userProfile.uid}_${serviceDetails.serviceId}.pdf`);
    formData.append('userId', userProfile.uid);
    formData.append('serviceId', serviceDetails.serviceId);
    formData.append('signerEmail', userProfile.email);
    formData.append('signerName', userProfile.name || userProfile.email);
    formData.append('paymentId', paymentDetails.paymentId);
    if (paymentDetails.orderId) {
      formData.append('orderId', paymentDetails.orderId);
    }
    formData.append('title', `${serviceDetails.serviceName} — ${serviceDetails.planName}`);

    const url = environment.production
      ? `${environment.apiUrl}/api/agreements/sign/send`
      : '/api/agreements/sign/send';

    return this.http.post<SignSendApiResponse>(url, formData);
  }

  /**
   * Poll API until signed PDF is stored server-side (Firestore updated by backend).
   */
  private startPollingEnvelopeComplete(envelopeId: string): void {
    if (this.pollTimers.has(envelopeId)) {
      return;
    }

    const intervalMs = 15000;
    const maxAttempts = 120;
    let attempts = 0;

    const baseUrl = environment.production
      ? environment.apiUrl
      : '';

    const tick = async () => {
      attempts += 1;
      try {
        const url = `${baseUrl}/api/agreements/sign/complete/${encodeURIComponent(envelopeId)}`;
        const res = await firstValueFrom(
          this.http.post<CompleteEnvelopeResponse>(url, {})
        );
        if (res.success && !res.pending && res.data) {
          const t = this.pollTimers.get(envelopeId);
          if (t) {
            clearInterval(t);
            this.pollTimers.delete(envelopeId);
          }
          console.log('AgreementService: Sign Secure envelope finalized:', envelopeId);
        }
      } catch (e) {
        console.warn('AgreementService: finalize poll error', e);
      }
      if (attempts >= maxAttempts) {
        const t = this.pollTimers.get(envelopeId);
        if (t) {
          clearInterval(t);
          this.pollTimers.delete(envelopeId);
        }
      }
    };

    void tick();
    const id = setInterval(() => {
      void tick();
    }, intervalMs);
    this.pollTimers.set(envelopeId, id);
  }

  /**
   * Generate agreement PDF and either upload to disk (legacy) or send via Sign Secure.
   */
  async generateAndUploadAgreement(
    userProfile: UserProfile,
    serviceDetails: ServiceDetails,
    paymentDetails: PaymentDetails
  ): Promise<AgreementData> {
    try {
      console.log('AgreementService: Generating agreement PDF...');
      const pdfData = await this.pdfGenerationService.generateAgreementPdf(
        userProfile,
        serviceDetails,
        paymentDetails
      );

      if (environment.useSignSecure) {
        console.log('AgreementService: Sending agreement via Sign Secure...');
        const signResponse = await firstValueFrom(
          this.signAgreementPDF(pdfData, userProfile, serviceDetails, paymentDetails)
        );

        if (!signResponse?.success || !signResponse.data?.envelopeId) {
          throw new Error(signResponse?.error || 'Sign Secure send failed');
        }

        const envelopeId = signResponse.data.envelopeId;
        const actionUrl = signResponse.data.recipients?.[0]?.actionUrl;

        this.startPollingEnvelopeComplete(envelopeId);

        const agreementData: AgreementData = {
          generatedDate: new Date(),
          serviceId: serviceDetails.serviceId,
          paymentId: paymentDetails.paymentId,
          orderId: paymentDetails.orderId || paymentDetails.paymentId,
          envelopeId,
          signingStatus: 'pending',
          actionUrl,
          fileName: `pending-${envelopeId}.pdf`,
        };

        console.log('AgreementService: Sign Secure envelope created:', envelopeId);
        return agreementData;
      }

      console.log('AgreementService: Uploading agreement PDF to server...');
      const uploadResponse = await firstValueFrom(this.uploadAgreementPDF(
        pdfData,
        userProfile.uid,
        serviceDetails.serviceId
      ));

      if (!uploadResponse || !uploadResponse.success) {
        throw new Error('Failed to upload agreement PDF');
      }

      const viewUrl = uploadResponse.data.viewUrl.startsWith('http')
        ? uploadResponse.data.viewUrl
        : `${environment.apiUrl}${uploadResponse.data.viewUrl}`;

      const downloadUrl = uploadResponse.data.downloadUrl.startsWith('http')
        ? uploadResponse.data.downloadUrl
        : `${environment.apiUrl}${uploadResponse.data.downloadUrl}`;

      const agreementData: AgreementData = {
        viewUrl,
        downloadUrl,
        fileName: uploadResponse.data.fileName,
        generatedDate: new Date(),
        serviceId: serviceDetails.serviceId,
        paymentId: paymentDetails.paymentId,
        orderId: paymentDetails.orderId || paymentDetails.paymentId,
        signingStatus: 'signed',
      };

      console.log('AgreementService: Agreement uploaded successfully:', agreementData.fileName);
      return agreementData;
    } catch (error) {
      console.error('AgreementService: Error generating and uploading agreement:', error);
      throw error;
    }
  }
}
