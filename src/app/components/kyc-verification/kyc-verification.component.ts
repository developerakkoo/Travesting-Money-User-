import { Component, EventEmitter, Output, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { DigiLockerService } from '../../services/digilocker.service';
import { FirebaseAuthService } from '../../services/firebase-auth.service';
import { UserManagementService, UserRegistrationData } from '../../services/user-management.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-kyc-verification',
  standalone: true,
  imports: [CommonModule, IonicModule],
  template: `
    <ion-card>
      <ion-card-header>
        <ion-card-title>KYC Verification</ion-card-title>
        <ion-card-subtitle>Complete your identity verification</ion-card-subtitle>
      </ion-card-header>
      
      <ion-card-content>
        <div *ngIf="!sessionId" class="verification-start">
          <p>Click the button below to start your KYC verification process. You'll be redirected to DigiLocker where you can securely verify your identity.</p>
          
          <ion-button 
            expand="block" 
            (click)="startKYCVerification()"
            [disabled]="isStarting"
            color="primary">
            {{ isStarting ? 'Starting Verification...' : 'Start KYC Verification' }}
          </ion-button>
        </div>
        
        <div *ngIf="sessionId && !isCompleted" class="verification-progress">
          <ion-text color="primary">
            <h3>Verification in Progress</h3>
          </ion-text>
          
          <p>You have been redirected to DigiLocker. Please complete the verification process there.</p>
          
          <div class="session-info">
            <strong>Session ID:</strong> {{ sessionId }}
          </div>
          
          <ion-button 
            expand="block" 
            (click)="checkVerificationStatus()"
            [disabled]="isChecking"
            fill="outline">
            {{ isChecking ? 'Checking Status...' : 'Check Verification Status' }}
          </ion-button>
          
          <div *ngIf="statusMessage" class="status-message">
            <ion-text [color]="getStatusColor()">
              {{ statusMessage }}
            </ion-text>
          </div>
        </div>
        
        <div *ngIf="verificationStatus === 'registering'" class="verification-registering">
          <ion-spinner name="crescent"></ion-spinner>
          <h3>Registering User...</h3>
          <p>{{ statusMessage }}</p>
          
          <div class="user-data">
            <h4>User Registration Data:</h4>
            <p><strong>Name:</strong> {{ userRegistrationData?.name }}</p>
            <p><strong>Email:</strong> {{ userRegistrationData?.email }}</p>
            <p><strong>Phone:</strong> {{ userRegistrationData?.phoneNumber }}</p>
            <p><strong>Aadhaar:</strong> {{ userRegistrationData?.aadhaarNumber }}</p>
          </div>
        </div>
        
        <div *ngIf="isCompleted" class="verification-complete">
          <ion-icon name="checkmark-circle" color="success" size="large"></ion-icon>
          <h3>Verification & Registration Completed!</h3>
          <p>Your KYC verification has been completed and user account created successfully.</p>
          
          <div class="verification-details">
            <h4>Verification Details:</h4>
            <p><strong>Name:</strong> {{ verificationData?.name || 'N/A' }}</p>
            <p><strong>Aadhaar Number:</strong> {{ verificationData?.aadhaar_number || 'N/A' }}</p>
            <p><strong>Date of Birth:</strong> {{ verificationData?.dob || 'N/A' }}</p>
            <p><strong>Gender:</strong> {{ verificationData?.gender || 'N/A' }}</p>
            <p><strong>Address:</strong> {{ verificationData?.address || 'N/A' }}</p>
          </div>
          
          <div class="user-credentials">
            <h4>Login Credentials:</h4>
            <p><strong>Email:</strong> {{ userRegistrationData?.email }}</p>
            <p><strong>Password:</strong> {{ userRegistrationData?.password }}</p>
            <p class="note">Please save these credentials. You'll be redirected to login shortly.</p>
          </div>
          
          <div class="raw-data">
            <h4>Raw Document Data:</h4>
            <pre>{{ verificationData | json }}</pre>
          </div>
        </div>
        
        <div *ngIf="errorMessage" class="error-message">
          <ion-text color="danger">
            <h3>Verification Error</h3>
            <p>{{ errorMessage }}</p>
          </ion-text>
          
          <ion-button 
            expand="block" 
            (click)="retryVerification()"
            fill="outline"
            color="danger">
            Retry Verification
          </ion-button>
        </div>
      </ion-card-content>
    </ion-card>
  `,
  styles: [`
    .verification-start, .verification-progress, .verification-complete, .error-message {
      text-align: center;
      margin: 20px 0;
    }
    
    .session-info {
      background: var(--ion-color-light);
      padding: 15px;
      border-radius: 8px;
      margin: 15px 0;
      font-family: monospace;
      word-break: break-all;
    }
    
    .status-message {
      margin-top: 15px;
      padding: 10px;
      background: var(--ion-color-light);
      border-radius: 8px;
    }
    
    .verification-details {
      text-align: left;
      background: var(--ion-color-light);
      padding: 15px;
      border-radius: 8px;
      margin-top: 15px;
    }
    
    .verification-details h4 {
      margin-top: 0;
      color: var(--ion-color-primary);
    }
    
    .raw-data {
      text-align: left;
      background: var(--ion-color-light);
      padding: 15px;
      border-radius: 8px;
      margin-top: 15px;
    }
    
    .raw-data h4 {
      margin-top: 0;
      color: var(--ion-color-primary);
    }
    
    .raw-data pre {
      background: var(--ion-color-light-shade);
      padding: 10px;
      border-radius: 4px;
      overflow-x: auto;
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    
    .verification-registering {
      text-align: center;
      margin: 20px 0;
    }
    
    .verification-registering ion-spinner {
      font-size: 64px;
      margin-bottom: 20px;
    }
    
    .user-data, .user-credentials {
      text-align: left;
      background: var(--ion-color-light);
      padding: 15px;
      border-radius: 8px;
      margin-top: 15px;
    }
    
    .user-data h4, .user-credentials h4 {
      margin-top: 0;
      color: var(--ion-color-primary);
    }
    
    .note {
      font-style: italic;
      color: var(--ion-color-medium);
      font-size: 14px;
      margin-top: 10px;
    }
    
    ion-icon {
      font-size: 64px;
      margin-bottom: 20px;
    }
  `]
})
export class KycVerificationComponent implements OnInit {
  @Output() verificationComplete = new EventEmitter<any>();
  @Output() verificationFailed = new EventEmitter<string>();
  
  sessionId: string | null = null;
  isStarting = false;
  isChecking = false;
  isCompleted = false;
  statusMessage = '';
  errorMessage = '';
  verificationData: any = null;
  
  // Add status tracking
  verificationStatus: 'idle' | 'initiating' | 'redirecting' | 'waiting' | 'checking' | 'completed' | 'failed' | 'registering' = 'idle';
  lastStatusCheck: Date | null = null;
  statusCheckCount = 0;
  
  // User registration data
  userRegistrationData: UserRegistrationData | null = null;
  isRegistering = false;

  constructor(
    private digiLockerService: DigiLockerService,
    private firebaseAuthService: FirebaseAuthService,
    private userManagementService: UserManagementService
  ) {}

  ngOnInit() {
    // Check if user is returning from DigiLocker redirect
    this.handleReturnFromDigiLocker();
  }

  private handleReturnFromDigiLocker() {
    // Check URL parameters for session ID (if redirected back)
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session_id');
    
    if (sessionId) {
      this.sessionId = sessionId;
      console.log('Session ID found in redirect URL:', sessionId);
      this.checkVerificationStatus();
    }
  }

  private cleanupUrl() {
    // Remove query parameters from URL without page reload
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
    console.log('Cleaned up URL to:', cleanUrl);
  }

  async startKYCVerification() {
    this.isStarting = true;
    this.verificationStatus = 'initiating';
    this.errorMessage = '';
    
    try {
      // Construct redirect URL with session ID as query parameter
      // This ensures we can track the session when user returns from DigiLocker
      const currentUrl = window.location.origin + window.location.pathname;
      const redirectUrl = `${currentUrl}?view=kyc&sessionId=`;
      
      const sessionData = await this.digiLockerService.initiateSession(redirectUrl);
      this.sessionId = sessionData.sessionId;
      
      // Store session ID in localStorage for backup tracking
      localStorage.setItem('digilocker_session_id', sessionData.sessionId);
      
      // Construct the full redirect URL with session ID
      const fullRedirectUrl = `${environment.digilocker.baseUrl}/kyc/digilocker/sessions/${sessionData.sessionId}/redirect?sessionId=${sessionData.sessionId}&returnTo=${encodeURIComponent(currentUrl)}`;
      
      console.log('Redirecting to DigiLocker with session ID:', sessionData.sessionId);
      console.log('Full redirect URL:', fullRedirectUrl);
      
      this.verificationStatus = 'redirecting';
      this.statusMessage = 'Redirecting to DigiLocker...';
      
      // Redirect user to DigiLocker
      window.location.href = fullRedirectUrl;
      
    } catch (error: any) {
      this.verificationStatus = 'failed';
      this.errorMessage = error.message || 'Failed to start KYC verification';
      this.verificationFailed.emit(this.errorMessage);
      console.error('KYC initiation error:', error);
    } finally {
      this.isStarting = false;
    }
  }

  async checkVerificationStatus() {
    if (!this.sessionId) return;
    
    this.isChecking = true;
    this.verificationStatus = 'checking';
    this.statusMessage = 'Checking verification status...';
    this.lastStatusCheck = new Date();
    this.statusCheckCount++;
    
    console.log(`Status check #${this.statusCheckCount} for session: ${this.sessionId}`);
    
    try {
      const status = await this.digiLockerService.checkSessionStatus(this.sessionId);
      
      console.log('Session status response:', status);
      
      if (status.data?.status === 'COMPLETED' || status.data?.status === 'succeeded') {
        this.verificationStatus = 'completed';
        this.statusMessage = 'Verification completed successfully! Fetching documents...';
        await this.fetchVerificationData();
      } else if (status.data?.status === 'PENDING' || status.data?.status === 'pending') {
        this.verificationStatus = 'waiting';
        this.statusMessage = 'Verification is still in progress. Please complete the process in DigiLocker.';
        
        // Auto-check again after 10 seconds
        setTimeout(() => {
          if (this.verificationStatus === 'waiting') {
            this.checkVerificationStatus();
          }
        }, 10000);
        
      } else if (status.data?.status === 'FAILED' || status.data?.status === 'failed') {
        this.verificationStatus = 'failed';
        this.errorMessage = 'Verification failed. Please try again.';
        this.verificationFailed.emit(this.errorMessage);
      } else {
        // Log unknown status for debugging
        console.log('Unknown status received:', status.data?.status);
        this.statusMessage = `Status: ${status.data?.status || 'Unknown'}`;
      }
      
    } catch (error: any) {
      this.verificationStatus = 'failed';
      this.errorMessage = error.message || 'Failed to check verification status';
      this.verificationFailed.emit(this.errorMessage);
      console.error('Status check error:', error);
    } finally {
      this.isChecking = false;
    }
  }

  private async fetchVerificationData() {
    try {
      console.log('Fetching Aadhaar document for session:', this.sessionId);
      
      const document = await this.digiLockerService.fetchAadhaarDocument(this.sessionId!);
      console.log('Aadhaar document response:', document);
      
      this.verificationData = document.document;
      this.statusMessage = 'Verification completed successfully! Documents retrieved.';
      
      console.log('Verification data set:', this.verificationData);
      
      // Extract Aadhaar data and prepare for registration
      await this.prepareUserRegistration();
      
    } catch (error: any) {
      console.error('Error fetching verification data:', error);
      this.errorMessage = 'Failed to fetch verification data: ' + error.message;
      this.verificationFailed.emit(this.errorMessage);
    }
  }

  private async prepareUserRegistration() {
    try {
      // Extract Aadhaar data
      const aadhaarData = this.verificationData;
      
      if (!aadhaarData) {
        throw new Error('No Aadhaar data available');
      }

      // Create user registration data
      this.userRegistrationData = {
        name: aadhaarData.name || 'User',
        email: `${aadhaarData.aadhaar_number}@temp.com`, // Temporary email
        phoneNumber: aadhaarData.mobile || '0000000000', // Use mobile from Aadhaar if available
        password: this.generateTemporaryPassword(), // Generate temporary password
        aadhaarNumber: aadhaarData.aadhaar_number
      };

      console.log('User registration data prepared:', this.userRegistrationData);
      
      // Start user registration process
      await this.registerUserToFirebase();
      
    } catch (error: any) {
      console.error('Error preparing user registration:', error);
      this.errorMessage = 'Failed to prepare user registration: ' + error.message;
      this.verificationFailed.emit(this.errorMessage);
    }
  }

  private async registerUserToFirebase() {
    try {
      this.verificationStatus = 'registering';
      this.isRegistering = true;
      this.statusMessage = 'Registering user to Firebase...';
      
      if (!this.userRegistrationData) {
        throw new Error('No user registration data available');
      }

      console.log('Starting Firebase user registration...');
      
      // Register user to Firebase
      const result = await this.firebaseAuthService.signUp(this.userRegistrationData);
      
      console.log('User registered successfully:', result.user?.uid);
      
      // Update status
      this.verificationStatus = 'completed';
      this.isCompleted = true;
      this.statusMessage = 'User registered successfully! Redirecting to login...';
      
      // Emit success event
      this.verificationComplete.emit({
        success: true,
        sessionId: this.sessionId,
        data: this.verificationData,
        user: result.user
      });
      
      // Redirect to login after a short delay
      setTimeout(() => {
        this.redirectToLogin();
      }, 2000);
      
    } catch (error: any) {
      console.error('Error registering user to Firebase:', error);
      this.verificationStatus = 'failed';
      this.errorMessage = 'Failed to register user: ' + error.message;
      this.verificationFailed.emit(this.errorMessage);
    } finally {
      this.isRegistering = false;
    }
  }

  private generateTemporaryPassword(): string {
    // Generate a random temporary password
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  private redirectToLogin() {
    // Navigate to login page
    window.location.href = '/login';
  }

  retryVerification() {
    this.sessionId = null;
    this.isCompleted = false;
    this.errorMessage = '';
    this.statusMessage = '';
    this.verificationData = null;
  }

  getStatusColor(): string {
    if (this.errorMessage) return 'danger';
    if (this.isCompleted) return 'success';
    return 'primary';
  }
}
