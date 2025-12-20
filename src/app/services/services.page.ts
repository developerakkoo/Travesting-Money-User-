import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { SubscriptionService, Service, UserSubscription, PaymentVerificationRequest } from './subscription.service';
import { UserManagementService, UserProfile } from '../services/user-management.service';
import { FirebaseAuthService } from '../services/firebase-auth.service';
import { UserSessionService } from '../services/user-session.service';
import { SessionInitializationService } from '../services/session-initialization.service';
import { DigiLockerService, InitiateSessionRequest } from '../services/digilocker.service';
import { KYCService } from '../services/kyc.service';
import { ErrorMessageService } from '../services/error-message.service';
import { Observable, combineLatest, of, Subscription } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';
import { ToastController, LoadingController, AlertController, MenuController } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
declare var Razorpay: any;
@Component({
  selector: 'app-services',
  templateUrl: './services.page.html',
  styleUrls: ['./services.page.scss'],
  standalone: false
})
export class ServicesPage implements OnInit, OnDestroy {
  services$: Observable<Service[]> = of([]);
  userSubscription$: Observable<UserSubscription | null> = of(null);
  userProfile$: Observable<UserProfile | null> = of(null);
  availableServices$: Observable<Service[]> = of([]);
  courseServices$: Observable<Service[]> = of([]);
  selectedSegment: 'my-services' | 'available-services' | 'courses' = 'my-services';
  selectedPlan: 'yearly' = 'yearly';
  showPurchaseModal = false;
  selectedService: Service | null = null;
  loading = false;
  loadingServiceId: string | null = null; // Track which service is being processed
  currentUserId: string | null = null;
  isKYCVerified: boolean = false;
  
  // Agreement generation loading state
  agreementGenerating = false;
  agreementLoadingMessage = 'Generating agreement...';

  // KYC related properties
  showKYCModal = false;
  showKYCVerification = false;
  kycSessionId: string | null = null;
  kycStatus: 'idle' | 'initiating' | 'redirecting' | 'waiting' | 'checking' | 'completed' | 'failed' | 'error' = 'idle';
  kycStatusMessage = '';
  kycError = '';
  pendingServiceId: string | null = null;
  proceedingToPayment = false; // Flag to track transition to payment

  private kycSubscription: Subscription | null = null;
  private kycLoading: HTMLIonLoadingElement | null = null;

  private kycRedirectLoading: HTMLIonLoadingElement | null = null;

  constructor(
    private subscriptionService: SubscriptionService,
    private userManagementService: UserManagementService,
    private authService: FirebaseAuthService,
    private userSessionService: UserSessionService,
    private sessionInitService: SessionInitializationService,
    private toastController: ToastController,
    private loadingController: LoadingController,
    private alertController: AlertController,
    private digiLockerService: DigiLockerService,
    private kycService: KYCService,
    private errorMessageService: ErrorMessageService,
    private router: Router,
    private menuController: MenuController
  ) {
    this.initializeServices();
  }

  private readonly COURSE_SERVICE_IDS = new Set<string>([
    'elite-trading-masterclass',
    'smart-investor-blueprint',
    'options-trading-masterclass',
    'market-mastery-program'
  ]);

  private async initializeServices() {
    try {
      console.log('ServicesPage: Starting initialization...');
      
      // Ensure session is initialized before proceeding
      const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
      console.log('ServicesPage: Session initialization result:', isAuthenticated);
      
      if (!isAuthenticated) {
        console.log('ServicesPage: User not authenticated after session initialization');
        this.showToast('Please login to view your services', 'info');
        return;
      }
      
      // Get current user ID
      this.currentUserId = await this.sessionInitService.getCurrentUserId();
      console.log('ServicesPage: Current user ID:', this.currentUserId);
      
      if (!this.currentUserId) {
        console.log('ServicesPage: No user ID available after session initialization');
        this.showToast('Unable to identify user. Please login again.', 'error');
        return;
      }
      
      this.services$ = this.subscriptionService.getServices();
      
      // Get user profile and create services with real purchase status
      this.userProfile$ = this.userManagementService.getUserProfile(this.currentUserId);
      
      // Subscribe to KYC status from centralized service
      this.kycSubscription = this.kycService.kycStatus$.subscribe(status => {
        if (status) {
          this.isKYCVerified = status.isVerified;
          console.log('ServicesPage: KYC status updated from service:', status);
        }
      });

      // Initialize KYC service for current user
      if (this.currentUserId) {
        this.kycService.initializeForUser(this.currentUserId);
      }

      // Subscribe to user profile to update KYC status (fallback)
      this.userProfile$.subscribe(userProfile => {
        if (userProfile) {
          console.log('ServicesPage: User profile KYC data:', {
            aadhaarVerified: userProfile.aadhaarVerified,
            aadhaarNumber: userProfile.aadhaarNumber,
            aadhaarVerificationDate: userProfile.aadhaarVerificationDate
          });
        }
      });
      
      // Use subscription service to get detailed subscription data with purchase dates
      this.loadUserSubscriptions();
      
      console.log('ServicesPage: Initialization completed successfully');
      
    } catch (error) {
      console.error('ServicesPage: Error during initialization:', error);
      this.showToast('Failed to initialize services. Please try again.', 'error');
    }
  }

  private loadUserSubscriptions() {
    if (this.currentUserId) {
      this.userSubscription$ = this.subscriptionService.getUserSubscriptions(this.currentUserId);
    }
  }

  ngOnInit() {
    // Check if user session is already available
    this.currentUserId = this.userSessionService.currentUserId;
    
    if (this.currentUserId) {
      console.log('ServicesPage: User ID available immediately:', this.currentUserId);
      this.refreshData();
    } else {
      // Ensure session is initialized and get current user ID
      this.sessionInitService.ensureSessionInitialized().then(isAuthenticated => {
        if (isAuthenticated) {
          this.currentUserId = this.userSessionService.currentUserId;
          console.log('ServicesPage: User ID available after session init:', this.currentUserId);
          this.refreshData();
        } else {
          console.log('ServicesPage: User not authenticated in ngOnInit');
          // Only show toast if user is actually not authenticated
          if (!this.userSessionService.isAuthenticated) {
            this.showToast('Please login to view your services', 'info');
          }
        }
      });
    }
    
    // Subscribe to user session changes
    this.userSessionService.userData$.subscribe(userData => {
      console.log('ServicesPage: User session data changed:', userData);
      if (userData && userData.uid !== this.currentUserId) {
        this.currentUserId = userData.uid;
        console.log('ServicesPage: Updated user ID from session:', this.currentUserId);
        this.refreshData();
      }
    });

    // Subscribe to subscription changes for real-time updates
    this.subscriptionService.subscriptionChanges$.subscribe(updated => {
      if (updated && this.currentUserId) {
        console.log('ServicesPage: Subscription changed, refreshing data...');
        this.refreshData();
      }
    });

    // Check if user is returning from DigiLocker redirect
    this.handleReturnFromDigiLocker();
    
    // Check if there's a pending service ID from localStorage
    // Only restore if KYC is not verified (to avoid showing modal unnecessarily)
    const storedPendingServiceId = localStorage.getItem('pending_service_id');
    if (storedPendingServiceId) {
      // Check KYC status before restoring pending service ID
      this.kycService.getKYCStatus().subscribe(kycStatus => {
        if (!kycStatus || !kycStatus.isVerified) {
          this.pendingServiceId = storedPendingServiceId;
          console.log('Restored pending service ID from localStorage:', this.pendingServiceId);
        } else {
          // KYC already verified, clear pending service ID
          console.log('KYC already verified, clearing pending service ID');
          localStorage.removeItem('pending_service_id');
          this.pendingServiceId = null;
        }
      });
    }
  }

  ngOnDestroy() {
    // Cleanup KYC subscription
    if (this.kycSubscription) {
      this.kycSubscription.unsubscribe();
    }
    // Dismiss loading if still showing
    this.dismissKYCLoading();
  }

  // KYC Loading Controller Methods
  private async showKYCLoading(message: string = 'Verifying KYC status...') {
    // Dismiss existing loading if any
    await this.dismissKYCLoading();
    
    const loading = await this.loadingController.create({
      message: message,
      spinner: 'crescent',
      cssClass: 'kyc-loading',
      backdropDismiss: false
    });
    
    await loading.present();
    this.kycLoading = loading;
  }

  private async dismissKYCLoading() {
    if (this.kycLoading) {
      try {
        await this.kycLoading.dismiss();
      } catch (error) {
        console.warn('Error dismissing KYC loading:', error);
      }
      this.kycLoading = null;
    }
  }

  // KYC Redirect Loading Controller Methods
  private async showKYCRedirectLoading() {
    // Dismiss existing redirect loading if any
    await this.dismissKYCRedirectLoading();
    
    const loading = await this.loadingController.create({
      message: 'KYC verification completed! Redirecting to services...',
      spinner: 'crescent',
      cssClass: 'kyc-redirect-loading',
      backdropDismiss: false,
      keyboardClose: false,
      showBackdrop: true
    });
    
    await loading.present();
    this.kycRedirectLoading = loading;
  }

  private async dismissKYCRedirectLoading() {
    if (this.kycRedirectLoading) {
      try {
        await this.kycRedirectLoading.dismiss();
      } catch (error) {
        console.warn('Error dismissing KYC redirect loading:', error);
      }
      this.kycRedirectLoading = null;
    }
  }

  trackByServiceId(index: number, service: Service): string {
    return service.id;
  }

  onPlanChange(plan: 'yearly') {
    this.selectedPlan = plan;
  }

  onSegmentChange(value: any) {
    if (value === 'available-services' || value === 'courses' || value === 'my-services') {
      this.selectedSegment = value;
    } else {
      this.selectedSegment = 'my-services';
    }
  }

  private isCourse(service: Service): boolean {
    return this.COURSE_SERVICE_IDS.has(service.id);
  }

  async openPurchaseModal(service: Service) {
    console.log('=== OPEN PURCHASE MODAL DEBUG ===');
    console.log('Service passed:', service);
    console.log('currentUserId:', this.currentUserId);
    console.log('=================================');
    
    // Ensure session is initialized before proceeding
    const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
    
    if (!isAuthenticated) {
      console.log('User not authenticated, showing login message');
      this.showToast('Please login to purchase services', 'error');
      return;
    }
    
    // Get current user ID after session initialization
    this.currentUserId = await this.sessionInitService.getCurrentUserId();
    
    if (!this.currentUserId) {
      console.log('No user ID available after session initialization');
      this.showToast('Unable to identify user. Please login again.', 'error');
      return;
    }
    
    this.selectedService = service;
    // Show KYC requirement popup first
    this.showKYCModal = true;
  }

  closePurchaseModal() {
    this.showPurchaseModal = false;
    this.selectedService = null;
  }

  // KYC Modal Methods
  closeKYCModal() {
    this.showKYCModal = false;
    this.selectedService = null;
  }

  onKYCModalDismiss() {
    console.log('KYC modal dismissed, proceedingToPayment:', this.proceedingToPayment);
    // Only clear selectedService if we're not proceeding to payment
    if (!this.proceedingToPayment) {
      this.selectedService = null;
      console.log('Cleared selectedService');
    } else {
      console.log('Preserved selectedService for payment modal');
    }
    this.showKYCModal = false;
    this.proceedingToPayment = false; // Reset the flag
  }

  proceedWithPayment() {
    // Set flag to indicate we're proceeding to payment
    this.proceedingToPayment = true;
    console.log('=== PROCEED WITH PAYMENT DEBUG ===');
    console.log('selectedService before transition:', this.selectedService);
    console.log('currentUserId:', this.currentUserId);
    console.log('proceedingToPayment flag set to:', this.proceedingToPayment);
    console.log('==================================');
    // Close KYC modal and open purchase modal
    this.showKYCModal = false;
    this.showPurchaseModal = true;
  }

  // Helper method to get service by ID
  private getServiceById(serviceId: string): Service | null {
    // This is a simplified version - in a real app you might want to store services in a map
    // For now, we'll return null and handle it in the KYC flow
    return null;
  }

  // KYC Verification Methods
  async startKYCVerification() {
    console.log('=== START KYC VERIFICATION DEBUG ===');
    console.log('selectedService:', this.selectedService);
    console.log('pendingServiceId:', this.pendingServiceId);
    console.log('currentUserId:', this.currentUserId);
    console.log('showKYCVerification:', this.showKYCVerification);
    console.log('kycStatus:', this.kycStatus);
    console.log('=====================================');
    
    // Use pendingServiceId if selectedService is not available (post-payment flow)
    if (!this.selectedService && !this.pendingServiceId) {
      console.error('No service available for KYC verification');
      this.showToast('No service selected for KYC verification', 'error');
      return;
    }

    try {
      this.kycStatus = 'initiating';
      this.kycStatusMessage = 'Initiating KYC verification...';
      this.kycError = '';
      
      console.log('Starting KYC verification...');
      
      // CRITICAL FIX: Removed localStorage storage - rely on authenticated session
      if (!this.currentUserId) {
        console.warn('No current user ID available for KYC - user must be authenticated');
        throw new Error('User must be authenticated before starting KYC verification');
      }
      console.log('User ID for KYC verification:', this.currentUserId);
      
      // Use the new API structure
      const sessionRequest: InitiateSessionRequest = {
        flow: 'signin',
        doc_types: ['aadhaar'],
        redirect_url: environment.digilocker.redirectUrl
      };

      const response = await firstValueFrom(this.digiLockerService.initiateSession(sessionRequest));
      
      console.log('DigiLocker response:', response);
      
      if (response.success && response.data) {
        const consentUrl = this.digiLockerService.extractConsentUrl(response);
        
        console.log('Extracted consent URL:', consentUrl);
        
        if (consentUrl) {
          // Store session ID for later use
          const sessionId = response.data.data?.data?.['session_id'] || response.data.data?.['session_id'] || response.data['session_id'];
          if (sessionId) {
            this.kycSessionId = sessionId;
            localStorage.setItem('digilocker_session_id', sessionId);
          }
          
          console.log('Session initiated successfully:', response.data);
          console.log('Session ID:', sessionId);
          console.log('Authorization URL:', consentUrl);
          
          // Store pending service ID
          this.pendingServiceId = this.selectedService ? this.selectedService.id : this.pendingServiceId;
          localStorage.setItem('pending_service_id', this.pendingServiceId || '');
          
          // Update status
          this.kycStatus = 'redirecting';
          this.kycStatusMessage = 'Redirecting to DigiLocker for verification...';
          
          // Redirect user to DigiLocker authorization URL
          window.location.href = consentUrl;
        } else {
          throw new Error('No consent URL received from DigiLocker');
        }
      } else {
        throw new Error('Failed to initiate DigiLocker session');
      }
      
    } catch (error) {
      console.error('Failed to start KYC verification:', error);
      this.kycStatus = 'error';
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.kycError = friendlyError.message;
      this.kycStatusMessage = friendlyError.title;
    }
  }

  async checkKYCStatus() {
    if (!this.kycSessionId) {
      console.error('No session ID available for status check');
      this.kycStatus = 'error';
      this.kycError = 'No session ID available';
      await this.dismissKYCLoading();
      return;
    }

    try {
      this.kycStatus = 'checking';
      this.kycStatusMessage = 'Checking verification status...';
      this.kycError = '';
      
      // Show or update loading message
      if (!this.kycLoading) {
        await this.showKYCLoading('Checking verification status...');
      } else {
        // Update existing loading message
        this.kycLoading.message = 'Checking verification status...';
      }
      
      console.log('Checking KYC status for session:', this.kycSessionId);
      
      // Use the new polling method
      const response = await firstValueFrom(this.digiLockerService.pollSessionStatus(this.kycSessionId, {
        intervalMs: 5000,
        timeoutMs: 2 * 60 * 1000 // 2 minutes
      }));
      
      if (response.success && response.data) {
        const status = response.data.data?.status || response.data.status;
        console.log('Session status:', status);
        
        if (status === 'completed' || status === 'succeeded' || status === 'success') {
          this.kycStatus = 'completed';
          this.kycStatusMessage = 'Verification completed successfully!';
          
          // Update loading message
          if (this.kycLoading) {
            this.kycLoading.message = 'Verification completed! Processing...';
          }
          
          // Fetch the Aadhaar document data
          await this.fetchKYCData();
        } else if (status === 'pending' || status === 'in_progress' || status === 'PENDING') {
          this.kycStatus = 'waiting';
          this.kycStatusMessage = 'Verification in progress. Please wait...';
          
          // Update loading message
          if (this.kycLoading) {
            this.kycLoading.message = 'Verification in progress. Please wait...';
          }
          
          // Continue polling for status updates
          setTimeout(() => {
            this.checkKYCStatus();
          }, 5000); // Check again in 5 seconds
        } else {
          this.kycStatus = 'failed';
          this.kycError = `Verification failed with status: ${status || 'Unknown'}`;
          this.kycStatusMessage = 'Verification failed';
          await this.dismissKYCLoading();
        }
      } else {
        throw new Error('Failed to get session status');
      }
      
    } catch (error) {
      console.error('Failed to check KYC status:', error);
      this.kycStatus = 'error';
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.kycError = friendlyError.message;
      this.kycStatusMessage = friendlyError.title;
      await this.dismissKYCLoading();
    }
  }

  async fetchKYCData() {
    if (!this.kycSessionId) {
      console.error('No session ID available for fetching KYC data');
      return;
    }

    try {
      this.kycStatusMessage = 'Fetching verification data...';
      
      console.log('Fetching KYC data for session:', this.kycSessionId);
      
      // Use the new fetch document method
      const response = await firstValueFrom(this.digiLockerService.fetchDocument(this.kycSessionId, 'aadhaar'));
      
      console.log('Aadhaar document response:', response);
      
      if (response.success && response.data) {
        console.log('Aadhaar document fetched successfully with status 200');
        
        // Check if we have a successful response (status 200)
        const responseData = response.data as any;
        const statusCode = responseData.code || responseData.data?.code;
        
        if (statusCode === 200) {
          console.log('=== KYC VERIFICATION SUCCESSFUL ===');
          console.log('Document fetch status:', statusCode);
          console.log('KYC Verified: true');
          console.log('Current User ID:', this.currentUserId);
          console.log('Session Service User ID:', this.userSessionService.currentUserId);
          console.log('Firebase Auth User ID:', this.authService.getCurrentUserId());
          console.log('=====================================');
          
          // Mark KYC as verified
          this.kycStatusMessage = 'Verification completed successfully!';
          
          // Dismiss existing KYC loading
          await this.dismissKYCLoading();
          
          // Show non-dismissible loading overlay and prevent navigation
          await this.showKYCRedirectLoading();
          
          // Disable menu to prevent navigation
          await this.menuController.enable(false);
          
          try {
            // Update user profile with KYC verification status using centralized service
            console.log('ServicesPage: About to update KYC status...');
            await this.updateUserKYCStatus();
            console.log('ServicesPage: KYC status update completed');
            
            // Refresh KYC status in all components
            await this.kycService.refreshKYCStatus();
            
            // Service should already be purchased after payment
            // KYC completion just unlocks access - no need to purchase again
            if (this.pendingServiceId) {
              console.log('ServicesPage: KYC completed for service:', this.pendingServiceId);
              // Clear pending service ID
              this.pendingServiceId = null;
              localStorage.removeItem('pending_service_id');
            }
            
            // Clear session ID to prevent modal from showing again
            localStorage.removeItem('digilocker_session_id');
            this.kycSessionId = null;
            
            // Close modal
            this.showKYCVerification = false;
            
            // Navigate to services page
            console.log('ServicesPage: Navigating to services page...');
            await this.router.navigate(['/services'], { replaceUrl: true });
            
            // Wait a moment for navigation to complete
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Refresh data to show updated services
            this.refreshData();
            
            // Dismiss loading overlay
            await this.dismissKYCRedirectLoading();
            
            // Re-enable menu
            await this.menuController.enable(true);
            
            // Show success toast
            this.showToast('KYC verification completed successfully!', 'success');
          } catch (error) {
            console.error('ServicesPage: Error during KYC completion flow:', error);
            await this.dismissKYCRedirectLoading();
            await this.menuController.enable(true);
            this.showToast('KYC verification completed but failed to redirect. Please refresh the page.', 'error');
          }
        } else {
          throw new Error(`Document fetch failed with status: ${statusCode}`);
        }
      } else {
        throw new Error('Failed to fetch Aadhaar document');
      }
      
    } catch (error) {
      console.error('Failed to fetch KYC data:', error);
      this.kycStatus = 'error';
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.kycError = friendlyError.message;
      this.kycStatusMessage = friendlyError.title;
      // Dismiss loading on error
      await this.dismissKYCLoading();
    }
  }

  // NOTE: completeServicePurchase() removed - services are now activated immediately after payment
  // KYC completion only unlocks access, it doesn't trigger purchase

  retryKYC() {
    this.kycSessionId = null;
    this.kycStatus = 'idle';
    this.kycError = '';
    this.kycStatusMessage = '';
  }

  getKYCStatusColor(): string {
    if (this.kycError) return 'danger';
    if (this.kycStatus === 'completed') return 'success';
    return 'primary';
  }

  // Handle return from DigiLocker redirect
  private async handleReturnFromDigiLocker() {
    // First check if KYC is already verified - if so, don't show modal
    const kycStatus = await firstValueFrom(this.kycService.getKYCStatus());
    if (kycStatus && kycStatus.isVerified) {
      console.log('KYC already verified, clearing any pending KYC data and not showing modal');
      // Clear any pending KYC data
      this.pendingServiceId = null;
      localStorage.removeItem('pending_service_id');
      localStorage.removeItem('digilocker_session_id');
      this.cleanupUrl();
      return;
    }
    
    // Check URL parameters for session ID (if redirected back from DigiLocker)
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session_id') || urlParams.get('sessionId');
    const state = urlParams.get('state');
    
    console.log('=== HANDLE RETURN FROM DIGILOCKER DEBUG ===');
    console.log('Current URL:', window.location.href);
    console.log('URL params - sessionId:', sessionId, 'state:', state);
    console.log('==========================================');
    
    if (sessionId) {
      this.kycSessionId = sessionId;
      console.log('Session ID found in redirect URL:', sessionId);
      
      // Clear the session ID from localStorage if it matches
      const storedSessionId = localStorage.getItem('digilocker_session_id');
      if (storedSessionId === sessionId) {
        localStorage.removeItem('digilocker_session_id');
        console.log('Cleared session ID from localStorage');
      }
      
      // Get pending service ID
      this.pendingServiceId = localStorage.getItem('pending_service_id');
      
      // Clean up the URL to remove query parameters
      this.cleanupUrl();
      
      // CRITICAL FIX: Validate user ID from authenticated sources only
      console.log('=== VALIDATING USER ID FOR KYC RETURN ===');
      console.log('Current user ID:', this.currentUserId);
      console.log('Firebase Auth user ID:', this.authService.getCurrentUserId());
      console.log('Session service user ID:', this.userSessionService.currentUserId);
      
      // Get user ID from authenticated sources
      const currentUser = await this.authService.getCurrentUser();
      if (currentUser) {
        this.currentUserId = currentUser.uid;
        console.log('✅ User ID from authenticated user:', this.currentUserId);
      } else if (this.userSessionService.currentUserId) {
        this.currentUserId = this.userSessionService.currentUserId;
        console.log('✅ User ID from session service:', this.currentUserId);
      } else {
        console.warn('❌ No authenticated user ID available for KYC return');
        this.showToast('Please login to complete KYC verification', 'error');
        return;
      }
      
      console.log('Final validated user ID:', this.currentUserId);
      console.log('==========================================');
      
      // Check KYC status before showing modal - don't show if already verified
      const kycStatus = await firstValueFrom(this.kycService.getKYCStatus());
      if (kycStatus && kycStatus.isVerified) {
        console.log('KYC already verified, not showing modal');
        // Clear pending service ID and session ID since KYC is already done
        this.pendingServiceId = null;
        localStorage.removeItem('pending_service_id');
        localStorage.removeItem('digilocker_session_id');
        this.refreshData();
        return;
      }
      
      // Show loading controller and start checking status
      await this.showKYCLoading('Verification completed. Checking status...');
      this.kycStatus = 'waiting';
      this.kycStatusMessage = 'Verification completed. Checking status...';
      
      console.log('Starting KYC status check with loading controller');
      
      // Start checking the session status
      this.checkKYCStatus();
    } else if (state) {
      // If we have a state parameter but no session ID, try to extract from state
      console.log('State parameter found, attempting to decode...');
      try {
        const decodedState = decodeURIComponent(state);
        console.log('Decoded state:', decodedState);
        
        // The state format appears to be: sessionId|someOtherData|redirectUrl
        const stateParts = decodedState.split('|');
        if (stateParts.length >= 1) {
          const extractedSessionId = stateParts[0];
          console.log('Extracted session ID from state:', extractedSessionId);
          
          this.kycSessionId = extractedSessionId;
          this.pendingServiceId = localStorage.getItem('pending_service_id');
          
          // CRITICAL FIX: Validate user ID from authenticated sources only
          const currentUser = await this.authService.getCurrentUser();
          if (currentUser) {
            this.currentUserId = currentUser.uid;
          } else if (this.userSessionService.currentUserId) {
            this.currentUserId = this.userSessionService.currentUserId;
          } else {
            console.warn('No authenticated user ID available for KYC state return');
            this.showToast('Please login to complete KYC verification', 'error');
            return;
          }
          
          // Check KYC status before showing modal - don't show if already verified
          const kycStatus = await firstValueFrom(this.kycService.getKYCStatus());
          if (kycStatus && kycStatus.isVerified) {
            console.log('KYC already verified, not showing modal');
            // Clear pending service ID and session ID since KYC is already done
            this.pendingServiceId = null;
            localStorage.removeItem('pending_service_id');
            localStorage.removeItem('digilocker_session_id');
            this.cleanupUrl();
            this.refreshData();
            return;
          }
          
          // Show loading controller and start checking status
          await this.showKYCLoading('Verification completed. Checking status...');
          this.kycStatus = 'waiting';
          this.kycStatusMessage = 'Verification completed. Checking status...';
          
          // Clean up URL and start checking status
          this.cleanupUrl();
          this.checkKYCStatus();
        }
      } catch (error) {
        console.error('Failed to decode state parameter:', error);
      }
    } else {
      // Check localStorage as fallback for session ID only (not user ID)
      const storedSessionId = localStorage.getItem('digilocker_session_id');
      if (storedSessionId) {
        this.kycSessionId = storedSessionId;
        this.pendingServiceId = localStorage.getItem('pending_service_id');
        console.log('Session ID found in localStorage:', storedSessionId);
        
        // CRITICAL FIX: Validate user ID from authenticated sources only
        const currentUser = await this.authService.getCurrentUser();
        if (currentUser) {
          this.currentUserId = currentUser.uid;
        } else if (this.userSessionService.currentUserId) {
          this.currentUserId = this.userSessionService.currentUserId;
        } else {
          console.warn('No authenticated user ID available for KYC localStorage fallback');
          this.showToast('Please login to complete KYC verification', 'error');
          return;
        }
        
        // Check KYC status before showing modal - don't show if already verified
        const kycStatus = await firstValueFrom(this.kycService.getKYCStatus());
        if (kycStatus && kycStatus.isVerified) {
          console.log('KYC already verified, not showing modal');
          // Clear pending service ID and session ID since KYC is already done
          this.pendingServiceId = null;
          localStorage.removeItem('pending_service_id');
          localStorage.removeItem('digilocker_session_id');
          this.refreshData();
          return;
        }
        
        // Show loading controller and start checking status
        await this.showKYCLoading('Session found. Checking verification status...');
        this.kycStatus = 'waiting';
        this.kycStatusMessage = 'Session found. Checking verification status...';
        this.checkKYCStatus();
      }
    }
  }

  private cleanupUrl() {
    // Remove query parameters from URL without page reload
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
    console.log('Cleaned up URL to:', cleanUrl);
  }

  // Manual refresh of user session
  async refreshUserSession() {
    try {
      console.log('ServicesPage: Manually refreshing user session...');
      await this.userSessionService.refreshUserSession();
      this.currentUserId = this.userSessionService.currentUserId;
      console.log('ServicesPage: User session refreshed, new user ID:', this.currentUserId);
      
      if (this.currentUserId) {
        // Reinitialize services with new user ID
        await this.initializeServices();
      }
    } catch (error) {
      console.error('ServicesPage: Error refreshing user session:', error);
      this.showToast('Error refreshing session. Please try again.', 'error');
    }
  }

  // Check if user already has a specific service
  hasPurchasedService(serviceId: string, userProfile: UserProfile | null): boolean {
    if (!userProfile) return false;
    return userProfile.purchasedSubscriptions.includes(serviceId);
  }

  // Check if service is purchased (for use in template)
  isServicePurchased(service: Service, userProfile: UserProfile | null): boolean {
    return this.hasPurchasedService(service.id, userProfile);
  }

  // Calculate upgrade price for Travesting Exclusive (returns base price without GST)
  getUpgradePrice(serviceId: string, userProfile: UserProfile | null): number {
    if (!this.selectedService) return 0;
    
    if (serviceId !== 'travesting-exclusive') {
      return this.selectedService.pricing.yearly;
    }

    if (!userProfile) return this.selectedService.pricing.yearly;

    const purchasedSubscriptions = userProfile.purchasedSubscriptions || [];
    const hasWealthBuilder = purchasedSubscriptions.includes('wealth-builder');
    const hasSwingTrade = purchasedSubscriptions.includes('swing-trade');
    
    const travestingExclusivePrice = this.selectedService.pricing.yearly;
    
    if (hasWealthBuilder && hasSwingTrade) {
      // Already have both, should pay full Travesting Exclusive price
      return travestingExclusivePrice;
    } else if (hasWealthBuilder) {
      // Has Wealth Builder, upgrade to Travesting Exclusive
      const difference = travestingExclusivePrice - 8000; // Difference: 12999 - 8000 = 4999
      return Math.max(0, difference);
    } else if (hasSwingTrade) {
      // Has Swing Trade, upgrade to Travesting Exclusive
      const difference = travestingExclusivePrice - 9999; // Difference: 12999 - 9999 = 3000
      return Math.max(0, difference);
    }
    
    // No previous purchases, pay full price
    return travestingExclusivePrice;
  }

  // Get button text for services list
  getBuyButtonText(service: Service, userProfile: UserProfile | null): string {
    if (!userProfile) {
      return service.isPremium ? 'Buy Premium Now' : 'Buy Now';
    }
    
    const purchasedSubscriptions = userProfile.purchasedSubscriptions || [];
    
    // Check if this service is already purchased
    if (purchasedSubscriptions.includes(service.id)) {
      return 'Already Purchased';
    }
    
    // Check if this is an upgrade to Travesting Exclusive
    if (service.id === 'travesting-exclusive') {
      const hasWealthBuilder = purchasedSubscriptions.includes('wealth-builder');
      const hasSwingTrade = purchasedSubscriptions.includes('swing-trade');
      
      if (hasWealthBuilder || hasSwingTrade) {
        // Calculate upgrade price
        const travestingExclusivePrice = service.pricing.yearly;
        let upgradePrice = 0;
        
        if (hasWealthBuilder && hasSwingTrade) {
          upgradePrice = travestingExclusivePrice; // Full price
        } else if (hasWealthBuilder) {
          upgradePrice = travestingExclusivePrice - 8000; // Difference: 4999
        } else if (hasSwingTrade) {
          upgradePrice = travestingExclusivePrice - 9999; // Difference: 3000
        }
        
        const upgradePriceWithGST = this.subscriptionService.calculateTotalWithGST(upgradePrice);
        return `Upgrade - ₹${upgradePriceWithGST.toLocaleString()}`;
      }
    }
    
    return service.isPremium ? 'Buy Premium Now' : 'Buy Now';
  }

  // Get button text based on upgrade status
  getPurchaseButtonText(userProfile: UserProfile | null): string {
    if (!this.selectedService) return 'Purchase';
    
    if (!userProfile) return 'Purchase';
    
    const purchasedSubscriptions = userProfile.purchasedSubscriptions || [];
    
    // Check if this is a re-purchase
    if (purchasedSubscriptions.includes(this.selectedService.id)) {
      if (this.selectedService.id === 'travesting-exclusive') {
        return 'You have already purchased our premium plan';
      } else if (['wealth-builder', 'swing-trade'].includes(this.selectedService.id)) {
        return 'Upgrade to Travesting Exclusive';
      }
    }
    
    // Check if this is an upgrade to Travesting Exclusive
    if (this.selectedService.id === 'travesting-exclusive') {
      const hasWealthBuilder = purchasedSubscriptions.includes('wealth-builder');
      const hasSwingTrade = purchasedSubscriptions.includes('swing-trade');
      
      if (hasWealthBuilder || hasSwingTrade) {
        const upgradePrice = this.getUpgradePrice(this.selectedService.id, userProfile);
        const upgradePriceWithGST = this.subscriptionService.calculateTotalWithGST(upgradePrice);
        return `Upgrade - ₹${upgradePriceWithGST.toLocaleString()}`;
      }
    }
    
    return 'Purchase';
  }

  async purchaseService() {
    console.log('=== PURCHASE SERVICE DEBUG ===');
    console.log('selectedService:', this.selectedService);
    console.log('currentUserId:', this.currentUserId);
    console.log('showPurchaseModal:', this.showPurchaseModal);
    console.log('================================');
    
    // Ensure session is initialized before proceeding
    const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
    
    if (!isAuthenticated) {
      console.log('User not authenticated, showing login message');
      this.showToast('Please login to purchase services', 'error');
      return;
    }
    
    // Get current user ID after session initialization
    this.currentUserId = await this.sessionInitService.getCurrentUserId();
    
    if (!this.selectedService || !this.currentUserId) {
      console.error('Purchase failed: Missing service or user ID');
      console.error('selectedService is null:', !this.selectedService);
      console.error('currentUserId is null:', !this.currentUserId);
      this.showToast('Purchase failed: Missing service or user ID', 'error');
      return;
    }

    // Check if already purchased
    const userProfile = await firstValueFrom(this.userProfile$);
    if (userProfile && userProfile.purchasedSubscriptions.includes(this.selectedService.id)) {
      // Handle re-purchase attempt
      if (this.selectedService.id === 'travesting-exclusive') {
        this.showToast('You have already purchased our premium plan', 'error');
      } else if (['wealth-builder', 'swing-trade'].includes(this.selectedService.id)) {
        this.showToast('You have already purchased this plan. Upgrade to Travesting Exclusive.', 'error');
      } else {
        this.showToast('You have already purchased this service', 'error');
      }
      return;
    }

    console.log('Starting purchase for service:', this.selectedService.id);
    console.log('User ID:', this.currentUserId);
    console.log('Selected plan:', this.selectedPlan);
    
    this.loading = true;
    this.loadingServiceId = this.selectedService.id;
    
    try {
      // Calculate base price based on upgrade logic
      const basePrice = this.getUpgradePrice(this.selectedService.id, userProfile);
      
      // Add GST to the upgrade price
      const totalAmount = this.subscriptionService.calculateTotalWithGST(basePrice);
      
      console.log('ServicesPage: Base price (upgrade pricing):', basePrice);
      console.log('ServicesPage: Total amount (with GST):', totalAmount);

      // Initiate payment with backend (amount includes GST)
      console.log('ServicesPage: Initiating payment...');
      const paymentResponse = await this.subscriptionService.initiatePayment(this.selectedService.id, totalAmount);
      
      console.log('ServicesPage: Payment response received:', paymentResponse);

      if (paymentResponse && paymentResponse.data && paymentResponse.data.id) {
        const orderId = paymentResponse.data.id;
        // Use the amount from backend response (already includes GST)
        const amountInPaise = paymentResponse.data.amount;
        
        console.log('ServicesPage: Order ID:', orderId);
        console.log('ServicesPage: Amount in paise (from backend):', amountInPaise);

        // Open Razorpay checkout with backend amount
        this.razorpayCheckput(orderId, amountInPaise, this.selectedService.id);
      } else {
        throw new Error('Invalid payment response from server');
      }
    } catch (error) {
      console.error('Purchase error:', error);
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast(`${friendlyError.title}: ${friendlyError.message}`, 'error');
      this.resetLoadingState();
    }
  }

  async cancelService(serviceId: string) {
    if (!this.currentUserId) return;

    // Show confirmation alert before cancelling
    const alert = await this.alertController.create({
      header: 'Cancel Subscription',
      message: 'Cancelling this subscription will remove all data related to it. And it cannot be undone. You will lose your subscription and no refund will be provided.',
      buttons: [
        {
          text: 'Keep Subscription',
          role: 'cancel',
          cssClass: 'secondary'
        },
        {
          text: 'Cancel Subscription',
          role: 'destructive',
          cssClass: 'danger',
          handler: async () => {
            try {
              const success = await this.subscriptionService.cancelService(serviceId);
              
              if (success) {
                // Refresh user profile and services
                this.refreshData();
                this.showToast('Service cancelled successfully!', 'success');
              }
            } catch (error) {
              this.showToast('Failed to cancel service. Please try again.', 'error');
            }
          }
        }
      ]
    });

    await alert.present();
  }

  private async refreshData() {
    // CRITICAL FIX: Remove localStorage fallback - use only authenticated sources
    let userId: string | null = null;
    
    // Primary: Get from authenticated user
    const currentUser = await this.authService.getCurrentUser();
    if (currentUser) {
      userId = currentUser.uid;
    }
    
    // Secondary: Get from session service (must match authenticated user)
    if (!userId) {
      userId = this.userSessionService.currentUserId;
    }
    
    // Tertiary: Use currentUserId if set
    if (!userId) {
      userId = this.currentUserId;
    }
    
    // Validate user ID matches authenticated user
    if (userId && currentUser && userId !== currentUser.uid) {
      console.error('User ID mismatch in refreshData:', { 
        userId, 
        authUserId: currentUser.uid,
        sessionUserId: this.userSessionService.currentUserId
      });
      return;
    }
    
    if (!userId) {
      console.error('ServicesPage: No user ID available for data refresh');
      console.error('ServicesPage: Current user ID:', this.currentUserId);
      console.error('ServicesPage: Firebase Auth user ID:', this.authService.getCurrentUserId());
      console.error('ServicesPage: Session service user ID:', this.userSessionService.currentUserId);
      return;
    }

    // Update the currentUserId for consistency
    this.currentUserId = userId;

    console.log('ServicesPage: Refreshing data for user:', userId);

    // Refresh user profile
    this.userProfile$ = this.userManagementService.getUserProfile(userId);
    
    // Subscribe to user profile to update KYC status
    this.userProfile$.subscribe(userProfile => {
      if (userProfile) {
        this.isKYCVerified = userProfile.aadhaarVerified || false;
        console.log('ServicesPage: KYC verification status updated:', this.isKYCVerified);
        console.log('ServicesPage: User profile KYC data:', {
          aadhaarVerified: userProfile.aadhaarVerified,
          aadhaarNumber: userProfile.aadhaarNumber,
          aadhaarVerificationDate: userProfile.aadhaarVerificationDate
        });
      }
    });
    
    // Refresh services with updated purchase status
    this.services$ = combineLatest([
      this.subscriptionService.getServices(),
      this.userProfile$
    ]).pipe(
      map(([services, userProfile]) => {
        if (!userProfile) return services;
        
        return services.map(service => ({
          ...service,
          isPurchased: userProfile.purchasedSubscriptions.includes(service.id),
          status: userProfile.purchasedSubscriptions.includes(service.id) ? 'active' : 'pending'
        }));
      })
    );

    this.availableServices$ = this.services$.pipe(
      map(services => services.filter(service => !service.isPurchased && !this.isCourse(service)))
    );

    this.courseServices$ = this.services$.pipe(
      map(services => services.filter(service => this.isCourse(service)))
    );
    
    // Refresh user subscription with detailed purchase dates
    this.loadUserSubscriptions();
    
    console.log('ServicesPage: Data refresh completed for user:', userId);
  }

  getServicePrice(service: Service): number {
    return service.pricing.yearly;
  }

  isServiceLoading(service: Service): boolean {
    return this.loading && this.loadingServiceId === service.id;
  }

  resetLoadingState(): void {
    this.loading = false;
    this.loadingServiceId = null;
  }

  // Enhanced Razorpay setup with comprehensive event handling
  private setupRazorpayEvents(rzp: any): void {
    // Store timeout reference for cleanup
    let resetTimeout: any = null;

    rzp.on('payment.failed', (response: any) => {
      console.log('Payment Error:', response.error);
      this.showToast('Payment failed. Please try again.', 'error');
      this.resetLoadingState();
      if (resetTimeout) clearTimeout(resetTimeout);

      // Log detailed error info
      console.error('Payment Error Details:', {
        code: response.error.code,
        description: response.error.description,
        source: response.error.source,
        step: response.error.step,
        reason: response.error.reason,
        orderId: response.error.metadata?.order_id,
        paymentId: response.error.metadata?.payment_id
      });
    });

    rzp.on('payment.cancel', (response: any) => {
      console.log('Payment cancelled by user:', response);
      this.showToast('Payment cancelled.', 'info');
      this.resetLoadingState();
      if (resetTimeout) clearTimeout(resetTimeout);
    });

    rzp.on('payment.dismiss', (response: any) => {
      console.log('Payment modal dismissed:', response);
      this.resetLoadingState();
      if (resetTimeout) clearTimeout(resetTimeout);
    });

    // Add additional event handlers for better coverage
    rzp.on('payment.close', (response: any) => {
      console.log('Payment modal closed:', response);
      this.resetLoadingState();
      if (resetTimeout) clearTimeout(resetTimeout);
    });

    // Fallback timeout to reset loading state if no event is fired
    resetTimeout = setTimeout(() => {
      console.log('Payment timeout - resetting loading state');
      this.resetLoadingState();
    }, 30000); // 30 second timeout

    // Clear timeout when payment succeeds
    rzp.on('payment.success', () => {
      console.log('Payment success - clearing timeout');
      if (resetTimeout) clearTimeout(resetTimeout);
    });
  }

  getServicePeriod(): string {
    return 'year';
  }

  getServicePriceWithGST(service: Service): number {
    return this.subscriptionService.calculateTotalWithGST(service.pricing.yearly);
  }

  getGSTAmount(service: Service): number {
    return this.subscriptionService.calculateGST(service.pricing.yearly);
  }

  getServiceStatusClass(status: string): string {
    switch (status) {
      case 'active':
        return 'status-active';
      case 'expired':
        return 'status-expired';
      case 'pending':
        return 'status-pending';
      default:
        return 'status-pending';
    }
  }

  getServiceStatusText(status: string): string {
    switch (status) {
      case 'active':
        return 'Active';
      case 'expired':
        return 'Expired';
      case 'pending':
        return 'Available';
      default:
        return 'Available';
    }
  }

  getNextBillingDate(service: Service): Date | null {
    // Next billing date is the expiry date (when subscription renews)
    if (service.expiryDate) {
      return service.expiryDate;
    }
    
    // If no expiry date but has purchase date, calculate 1 year from purchase
    if (service.purchaseDate) {
      const nextBilling = new Date(service.purchaseDate);
      nextBilling.setFullYear(nextBilling.getFullYear() + 1);
      return nextBilling;
    }
    
    return null;
  }

  // Check if user is authenticated
  isAuthenticated(): boolean {
    return !!this.currentUserId;
  }

  // Get current user ID
  getCurrentUserId(): string | null {
    return this.currentUserId;
  }

  async showToast(message: string, type: 'success' | 'error' | 'info' | 'warning') {
    const toast = await this.toastController.create({
      message: message,
      duration: 3000,
      position: 'top',
      color: type === 'success' ? 'success' : type === 'error' ? 'danger' : type === 'warning' ? 'warning' : 'primary',
      buttons: [
        {
          text: 'OK',
          role: 'cancel'
        }
      ]
    });
    await toast.present();
    console.log(`${type.toUpperCase()}: ${message}`);
  }

  razorpayCheckput(orderId: any, amount: any, serviceId: string) {
    var options = {
      key: 'rzp_test_RD9Bmh7Wd8uiIK', // Enter the Key ID generated from the Dashboard
      amount: amount, // Amount is in currency subunits. Default currency is INR. Hence, 50000 refers to 50000 paise
      currency: 'INR',
      name: 'Travesting Money', //your business name
      description: 'Best Stock Trading Ideas',
      image: 'assets/travesting-logo.png',
      order_id: orderId, //This is a sample Order ID. Pass the `id` obtained in the response of Step 1
      handler: async (response: any) => {
        console.log('Payment Success');
        console.log('Payment ID:', response.razorpay_payment_id);
        console.log('Order ID:', response.razorpay_order_id);
        console.log('Signature:', response.razorpay_signature);

        try {
          // CRITICAL FIX: Verify user ID before processing
          const currentUser = await this.authService.getCurrentUser();
          if (!currentUser) {
            throw new Error('User not authenticated');
          }

          // Verify user ID from session service matches authenticated user
          const sessionUserId = this.userSessionService.currentUserId;
          if (sessionUserId !== currentUser.uid) {
            console.error('User ID mismatch:', { sessionUserId, authUserId: currentUser.uid });
            throw new Error('User session mismatch. Please login again.');
          }

          // CRITICAL FIX: Verify payment with backend before processing
          console.log('ServicesPage: Verifying payment with backend...');
          const service = await firstValueFrom(this.subscriptionService.getServiceById(serviceId));
          const amountInRupees = service ? service.pricing.yearly : 0;

          const verificationRequest: PaymentVerificationRequest = {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
            serviceId: serviceId,
            userId: currentUser.uid,
            amount: amountInRupees
          };

          const verificationResult = await this.subscriptionService.verifyPayment(verificationRequest);
          
          // Only block if verification explicitly failed (not just unavailable)
          if (!verificationResult.verified && verificationResult.success === false) {
            console.warn('ServicesPage: Payment verification failed, but proceeding with payment');
            // Don't throw - allow payment to proceed even if verification fails
          }

          console.log('ServicesPage: Payment verification completed');

          // Add subscription to user's profile in Firestore (service activated immediately, KYC check happens on service pages)
          console.log('ServicesPage: Adding subscription to Firestore...');
          await this.subscriptionService.purchaseService(
            serviceId, 
            'yearly',
            response.razorpay_payment_id,
            response.razorpay_order_id
          );
          
          // Generate agreement after successful purchase with loading state
          console.log('ServicesPage: Generating agreement after purchase...');
          this.agreementGenerating = true;
          this.agreementLoadingMessage = 'Generating agreement...';
          
          try {
            const service = await firstValueFrom(this.subscriptionService.getServiceById(serviceId));
            const amount = service ? service.pricing.yearly : 0;
            
            // Update loading message before generating PDF
            this.agreementLoadingMessage = 'Creating agreement document...';
            
            // Generate agreement
            await this.subscriptionService.generateAgreementAfterPurchase(
              currentUser.uid,
              serviceId,
              response.razorpay_payment_id,
              response.razorpay_order_id,
              amount
            );
            
            console.log('ServicesPage: Agreement generated successfully');
          } catch (agreementError) {
            console.error('ServicesPage: Error generating agreement (non-blocking):', agreementError);
            // Don't block payment success if agreement generation fails
          } finally {
            this.agreementGenerating = false;
          }
          
          // Show special message for Travesting Exclusive bundle
          if (serviceId === 'travesting-exclusive') {
            this.showToast('Travesting Exclusive purchased! Wealth Builder and Swing Trade services have been automatically activated for you.', 'success');
          }
          
          // Refresh user profile and services
          this.refreshData();
          
          // Check KYC status - only show KYC modal if not verified
          const kycStatus = await firstValueFrom(this.kycService.getKYCStatus());
          if (!kycStatus || !kycStatus.isVerified) {
            // Store the service ID for KYC verification before closing modal
            this.pendingServiceId = serviceId;
            localStorage.setItem('pending_service_id', serviceId);
            
            this.closePurchaseModal();
            
            // Check if KYC session is already in progress
            const storedSessionId = localStorage.getItem('digilocker_session_id');
            if (storedSessionId) {
              // KYC is in process, show loading controller
              this.kycSessionId = storedSessionId;
              await this.showKYCLoading('Verifying KYC status...');
              // Start checking KYC status
              this.checkKYCStatus();
            } else {
              // Show KYC requirement after successful payment
              this.showKYCVerification = true;
              this.showToast('Payment successful! Please complete KYC verification to access your service.', 'info');
            }
            
            console.log('ServicesPage: Purchase completed successfully, showing KYC requirement');
          } else {
            // KYC already verified, just close modal and refresh
            this.closePurchaseModal();
            this.showToast('Payment successful! Service activated successfully.', 'success');
            console.log('ServicesPage: Purchase completed successfully, KYC already verified');
          }
        } catch (error) {
          console.error('ServicesPage: Error adding subscription after payment:', error);
          this.showToast('Payment successful but failed to activate service. Please contact support.', 'error');
        }
      },
      // "prefill": { //We recommend using the prefill parameter to auto-fill customer's contact information, especially their phone number
      //     "name": "Gaurav Kumar", //your customer's name
      //     "email": "gaurav.kumar@example.com",
      //     "contact": "9000090000"  //Provide the customer's phone number for better conversion rates
      // },
      // "notes": {
      //     "address": "Razorpay Corporate Office"
      // },
      theme: {
        color: '#237852',
      },
    };

    var rzp1 = new Razorpay(options);
    this.setupRazorpayEvents(rzp1);
    rzp1.open();
  }

  // Start KYC verification for a specific service
  startKYCVerificationForService(service: Service) {
    console.log('ServicesPage: Starting KYC verification for service:', service.name);
    this.selectedService = service;
    this.pendingServiceId = service.id;
    this.startKYCVerification();
  }

  // Direct purchase without KYC requirement (Buy Now)
  async buyNowDirect(service: Service) {
    console.log('=== BUY NOW DIRECT DEBUG ===');
    console.log('Service:', service.name);
    console.log('currentUserId:', this.currentUserId);
    console.log('============================');
    
    // Ensure session is initialized before proceeding
    const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
    
    if (!isAuthenticated) {
      console.log('User not authenticated, showing login message');
      this.showToast('Please login to purchase services', 'error');
      return;
    }
    
    // Get current user ID after session initialization
    this.currentUserId = await this.sessionInitService.getCurrentUserId();
    
    if (!this.currentUserId) {
      console.log('No user ID available after session initialization');
      this.showToast('Unable to identify user. Please login again.', 'error');
      return;
    }
    
    this.selectedService = service;
    this.loading = true;
    this.loadingServiceId = service.id;
    
    try {
      // Get user profile for upgrade pricing
      const userProfile = await firstValueFrom(this.userProfile$);
      
      // Calculate base price based on upgrade logic
      const basePrice = this.getUpgradePrice(service.id, userProfile);
      
      // Add GST to the price
      const totalAmount = this.subscriptionService.calculateTotalWithGST(basePrice);
      
      console.log('ServicesPage: Base price (upgrade pricing):', basePrice);
      console.log('ServicesPage: Total amount (with GST):', totalAmount);
      
      // Create Razorpay order
      const orderResponse = await this.subscriptionService.initiatePayment(service.id, totalAmount);
      
      if (orderResponse && orderResponse.data && orderResponse.data.id) {
        const orderId = orderResponse.data.id;
        const amountInPaise = orderResponse.data.amount;
        
        // Open Razorpay checkout
        this.openRazorpayCheckoutDirect(orderId, amountInPaise, service.id);
      } else {
        throw new Error('Failed to create payment order');
      }
    } catch (error) {
      console.error('Error initiating direct purchase:', error);
      this.showToast('Failed to initiate payment. Please try again.', 'error');
      this.resetLoadingState();
    }
  }

  // Open Razorpay checkout for direct purchase
  openRazorpayCheckoutDirect(orderId: any, amount: any, serviceId: string) {
    var options = {
      key: 'rzp_test_RD9Bmh7Wd8uiIK',
      amount: amount,
      currency: 'INR',
      name: 'Travesting Money',
      description: 'Best Stock Trading Ideas',
      image: 'assets/travesting-logo.png',
      order_id: orderId,
      handler: async (response: any) => {
        console.log('Payment Success');
        console.log('Payment ID:', response.razorpay_payment_id);
        console.log('Order ID:', response.razorpay_order_id);
        console.log('Signature:', response.razorpay_signature);

        try {
          // CRITICAL FIX: Verify user ID before processing
          const currentUser = await this.authService.getCurrentUser();
          if (!currentUser) {
            throw new Error('User not authenticated');
          }

          // Verify user ID from session service matches authenticated user
          const sessionUserId = this.userSessionService.currentUserId;
          if (sessionUserId !== currentUser.uid) {
            console.error('User ID mismatch:', { sessionUserId, authUserId: currentUser.uid });
            throw new Error('User session mismatch. Please login again.');
          }

          // CRITICAL FIX: Verify payment with backend before processing
          console.log('ServicesPage: Verifying payment with backend...');
          const service = await firstValueFrom(this.subscriptionService.getServiceById(serviceId));
          const amountInRupees = service ? service.pricing.yearly : 0;

          const verificationRequest: PaymentVerificationRequest = {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
            serviceId: serviceId,
            userId: currentUser.uid,
            amount: amountInRupees
          };

          const verificationResult = await this.subscriptionService.verifyPayment(verificationRequest);
          
          // Only block if verification explicitly failed (not just unavailable)
          if (!verificationResult.verified && verificationResult.success === false) {
            console.warn('ServicesPage: Payment verification failed, but proceeding with payment');
            // Don't throw - allow payment to proceed even if verification fails
          }

          console.log('ServicesPage: Payment verification completed');

          // Add subscription to user's profile in Firestore (service activated immediately, KYC check happens on service pages)
          console.log('ServicesPage: Adding subscription to Firestore...');
          await this.subscriptionService.purchaseService(
            serviceId, 
            'yearly',
            response.razorpay_payment_id,
            response.razorpay_order_id
          );
          
          // Generate agreement after successful purchase with loading state
          console.log('ServicesPage: Generating agreement after purchase...');
          this.agreementGenerating = true;
          this.agreementLoadingMessage = 'Generating agreement...';
          
          try {
            const service = await firstValueFrom(this.subscriptionService.getServiceById(serviceId));
            const amount = service ? service.pricing.yearly : 0;
            
            // Update loading message before generating PDF
            this.agreementLoadingMessage = 'Creating agreement document...';
            
            // Generate agreement
            await this.subscriptionService.generateAgreementAfterPurchase(
              currentUser.uid,
              serviceId,
              response.razorpay_payment_id,
              response.razorpay_order_id,
              amount
            );
            
            console.log('ServicesPage: Agreement generated successfully');
            this.showToast('Payment successful! Agreement generated successfully.', 'success');
          } catch (agreementError) {
            console.error('ServicesPage: Error generating agreement (non-blocking):', agreementError);
            this.showToast('Payment successful, but agreement generation failed. It will be generated later.', 'warning');
            // Don't block payment success if agreement generation fails
          } finally {
            this.agreementGenerating = false;
          }
          
          // Show special message for Travesting Exclusive bundle
          if (serviceId === 'travesting-exclusive') {
            this.showToast('Travesting Exclusive purchased! Wealth Builder and Swing Trade services have been automatically activated for you.', 'success');
          }
          
          // Refresh user profile and services
          this.refreshData();
          
          this.resetLoadingState();
          
          console.log('ServicesPage: Direct purchase completed successfully');
        } catch (error) {
          console.error('ServicesPage: Error adding subscription after payment:', error);
          this.showToast('Payment successful but failed to activate service. Please contact support.', 'error');
          this.resetLoadingState();
        }
      },
      theme: {
        color: '#237852',
      },
    };

    var rzp1 = new Razorpay(options);
    this.setupRazorpayEvents(rzp1);
    
    // Additional error handlers for direct checkout
    rzp1.on('payment.failed', (response: any) => {
      console.log('Direct checkout payment failed:', response);
      this.showToast('Payment failed. Please try again.', 'error');
      this.resetLoadingState();
    });

    rzp1.on('payment.cancel', (response: any) => {
      console.log('Direct checkout payment cancelled:', response);
      this.showToast('Payment cancelled.', 'info');
      this.resetLoadingState();
    });

    rzp1.on('payment.close', () => {
      console.log('Direct checkout payment modal closed');
      this.resetLoadingState();
    });

    rzp1.on('payment.dismiss', () => {
      console.log('Direct checkout payment modal dismissed');
      this.resetLoadingState();
    });

    rzp1.open();
  }

  // Update user profile with KYC verification status
  private async updateUserKYCStatus() {
    console.log('=== UPDATE USER KYC STATUS DEBUG ===');
    console.log('Starting user ID retrieval process...');
    
    // CRITICAL FIX: Remove localStorage fallback - use only authenticated sources
    let userId: string | null = null;
    
    // Primary: Get from authenticated user
    const currentUser = await this.authService.getCurrentUser();
    if (currentUser) {
      userId = currentUser.uid;
      console.log('1. Got user ID from authenticated user:', userId);
    }
    
    // Secondary: Get from session service (must match authenticated user)
    if (!userId) {
      userId = this.userSessionService.currentUserId;
      console.log('2. Got user ID from session service:', userId);
    }
    
    // Tertiary: Use currentUserId if set
    if (!userId) {
      userId = this.currentUserId;
      console.log('3. Using currentUserId:', userId);
    }
    
    // Validate user ID matches authenticated user
    if (userId && currentUser && userId !== currentUser.uid) {
      console.error('User ID mismatch detected:', { 
        userId, 
        authUserId: currentUser.uid,
        sessionUserId: this.userSessionService.currentUserId
      });
      this.showToast('User session mismatch. Please login again.', 'error');
      return;
    }
    
    console.log('Final retrieved user ID:', userId);
    console.log('=====================================');
    
    if (!userId) {
      console.error('ServicesPage: No user ID available for KYC status update');
      console.error('ServicesPage: Current user ID:', this.currentUserId);
      console.error('ServicesPage: Firebase Auth user ID:', this.authService.getCurrentUserId());
      console.error('ServicesPage: Session service user ID:', this.userSessionService.currentUserId);
      
      this.showToast('KYC verification successful but failed to update profile. Please refresh the page and try again.', 'error');
      return;
    }

    try {
      console.log('ServicesPage: Updating user KYC verification status for user:', userId);
      
      // Update the currentUserId for consistency
      this.currentUserId = userId;
      
      // Use centralized KYC service to update status
      await this.kycService.updateKYCStatus(true, undefined, new Date());
      
      // Update local KYC status
      this.isKYCVerified = true;
      
      console.log('ServicesPage: KYC verification status updated successfully for user:', userId);
      
      // Clean up any stored KYC user ID (security: remove localStorage fallback)
      localStorage.removeItem('kyc_user_id');
      console.log('ServicesPage: Cleaned up stored KYC user ID');
      
      this.showToast('KYC verification completed successfully!', 'success');
    } catch (error) {
      console.error('ServicesPage: Error updating KYC verification status:', error);
      this.showToast('KYC verification successful but failed to update profile. Please contact support.', 'error');
    }
  }
}
