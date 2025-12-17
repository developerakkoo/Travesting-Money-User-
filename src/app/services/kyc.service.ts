import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { map, switchMap, tap, catchError } from 'rxjs/operators';
import { UserManagementService } from './user-management.service';
import { UserSessionService } from './user-session.service';
import { firstValueFrom } from 'rxjs';

export interface KYCStatus {
  isVerified: boolean;
  verificationDate?: Date | null;
  aadhaarNumber?: string | null;
  lastChecked?: Date;
}

@Injectable({
  providedIn: 'root'
})
export class KYCService {
  private kycStatusSubject = new BehaviorSubject<KYCStatus | null>(null);
  public kycStatus$: Observable<KYCStatus | null> = this.kycStatusSubject.asObservable();
  
  private currentUserId: string | null = null;
  private statusCache: Map<string, KYCStatus> = new Map();

  constructor(
    private userManagementService: UserManagementService,
    private userSessionService: UserSessionService
  ) {
    // Initialize with current user ID if available
    this.currentUserId = this.userSessionService.currentUserId;
    
    // Subscribe to user session changes
    if (this.currentUserId) {
      this.loadKYCStatus(this.currentUserId);
    }
  }

  /**
   * Get current KYC status for the logged-in user
   */
  getKYCStatus(): Observable<KYCStatus | null> {
    const userId = this.getCurrentUserId();
    
    if (!userId) {
      this.kycStatusSubject.next(null);
      return of(null);
    }

    // Check cache first
    const cached = this.statusCache.get(userId);
    if (cached && cached.lastChecked) {
      const cacheAge = Date.now() - cached.lastChecked.getTime();
      // Use cache if less than 30 seconds old
      if (cacheAge < 30000) {
        this.kycStatusSubject.next(cached);
        return of(cached);
      }
    }

    // Load from Firestore
    return this.loadKYCStatus(userId);
  }

  /**
   * Load KYC status from Firestore
   */
  private loadKYCStatus(userId: string): Observable<KYCStatus | null> {
    return this.userManagementService.getUserProfile(userId).pipe(
      map(profile => {
        if (!profile) {
          const status: KYCStatus = {
            isVerified: false,
            lastChecked: new Date()
          };
          this.statusCache.set(userId, status);
          this.kycStatusSubject.next(status);
          return status;
        }

        const status: KYCStatus = {
          isVerified: profile.aadhaarVerified || false,
          verificationDate: profile.aadhaarVerificationDate || null,
          aadhaarNumber: profile.aadhaarNumber || null,
          lastChecked: new Date()
        };

        this.statusCache.set(userId, status);
        this.currentUserId = userId;
        this.kycStatusSubject.next(status);
        return status;
      }),
      catchError(error => {
        console.error('Error loading KYC status:', error);
        const status: KYCStatus = {
          isVerified: false,
          lastChecked: new Date()
        };
        this.kycStatusSubject.next(status);
        return of(status);
      })
    );
  }

  /**
   * Update KYC status after verification
   */
  async updateKYCStatus(verified: boolean, aadhaarNumber?: string, verificationDate?: Date): Promise<void> {
    const userId = this.getCurrentUserId();
    
    if (!userId) {
      console.error('KYCService: No user ID available for KYC status update');
      throw new Error('User not authenticated');
    }

    try {
      const updateData: any = {
        aadhaarVerified: verified,
        aadhaarVerificationDate: verificationDate || new Date()
      };

      if (aadhaarNumber !== undefined) {
        updateData.aadhaarNumber = aadhaarNumber;
      }

      await this.userManagementService.updateUserProfile(userId, updateData);

      // Update local cache and notify subscribers
      const status: KYCStatus = {
        isVerified: verified,
        verificationDate: verificationDate || new Date(),
        aadhaarNumber: aadhaarNumber || null,
        lastChecked: new Date()
      };

      this.statusCache.set(userId, status);
      this.currentUserId = userId;
      this.kycStatusSubject.next(status);

      console.log('KYCService: KYC status updated successfully:', status);
    } catch (error) {
      console.error('KYCService: Error updating KYC status:', error);
      throw error;
    }
  }

  /**
   * Check if current user is KYC verified
   */
  isKYCVerified(): Observable<boolean> {
    return this.getKYCStatus().pipe(
      map(status => status?.isVerified || false)
    );
  }

  /**
   * Refresh KYC status from Firestore
   */
  async refreshKYCStatus(): Promise<void> {
    const userId = this.getCurrentUserId();
    
    if (!userId) {
      console.warn('KYCService: No user ID available for refresh');
      return;
    }

    // Clear cache for this user
    this.statusCache.delete(userId);
    
    // Reload from Firestore
    await firstValueFrom(this.loadKYCStatus(userId));
  }

  /**
   * Get current user ID from various sources
   * CRITICAL FIX: Removed localStorage fallback for security
   */
  private getCurrentUserId(): string | null {
    // Use session service only (authenticated source)
    if (this.userSessionService.currentUserId) {
      return this.userSessionService.currentUserId;
    }

    // Use cached currentUserId if available
    if (this.currentUserId) {
      return this.currentUserId;
    }

    return null;
  }

  /**
   * Initialize KYC service for a specific user
   */
  initializeForUser(userId: string): void {
    this.currentUserId = userId;
    this.loadKYCStatus(userId).subscribe();
  }

  /**
   * Clear KYC status (useful for logout)
   */
  clearKYCStatus(): void {
    this.kycStatusSubject.next(null);
    this.statusCache.clear();
    this.currentUserId = null;
  }
}

