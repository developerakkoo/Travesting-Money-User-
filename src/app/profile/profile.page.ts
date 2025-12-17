import { Component, OnInit, OnDestroy } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { FirebaseAuthService } from '../services/firebase-auth.service';
import { UserManagementService, UserProfile } from '../services/user-management.service';
import { UserSessionService } from '../services/user-session.service';
import { SessionInitializationService } from '../services/session-initialization.service';
import { SubscriptionService, Service } from '../services/subscription.service';
import { KYCService } from '../services/kyc.service';
import { ErrorMessageService } from '../services/error-message.service';
import { Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: false
})
export class ProfilePage implements OnInit, OnDestroy {
  userProfile: UserProfile | null = null;
  userSubscriptions: Service[] = [];
  allServices: Service[] = [];
  isLoading = true;
  isEditing = false;
  isChangingPassword = false;
  
  // Form data for editing
  editForm = {
    name: '',
    email: '',
    phoneNumber: ''
  };

  // Password change form
  passwordForm = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  };

  private userSubscription: Subscription | null = null;
  private kycSubscription: Subscription | null = null;

  constructor(
    private authService: FirebaseAuthService,
    private userManagementService: UserManagementService,
    private userSessionService: UserSessionService,
    private sessionInitService: SessionInitializationService,
    private subscriptionService: SubscriptionService,
    private alertController: AlertController,
    private toastController: ToastController,
    private kycService: KYCService,
    private errorMessageService: ErrorMessageService
  ) { }

  ngOnInit() {
    this.loadUserProfile();
  }

  ngOnDestroy() {
    if (this.userSubscription) {
      this.userSubscription.unsubscribe();
    }
    if (this.kycSubscription) {
      this.kycSubscription.unsubscribe();
    }
  }

  async loadUserProfile() {
    this.isLoading = true;
    
    try {
      // Check Firebase auth state directly first
      const firebaseUser = this.authService.getCurrentUser();
      console.log('ProfilePage: Firebase user check:', firebaseUser?.uid);
      
      if (!firebaseUser) {
        console.log('ProfilePage: No Firebase user found');
        this.showToast('Please login to view your profile', 'error');
        this.isLoading = false;
        return;
      }
      
      // Ensure session is initialized before proceeding
      const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
      
      if (!isAuthenticated) {
        this.showToast('Please login to view your profile', 'error');
        this.isLoading = false;
        return;
      }
      
      const currentUserId = await this.sessionInitService.getCurrentUserId();
      if (!currentUserId) {
        this.showToast('Unable to identify user. Please login again.', 'error');
        this.isLoading = false;
        return;
      }

      // Initialize KYC service for current user
      this.kycService.initializeForUser(currentUserId);

      // Subscribe to KYC status changes
      this.kycSubscription = this.kycService.kycStatus$.subscribe(status => {
        if (status && this.userProfile) {
          // Update user profile with latest KYC status
          this.userProfile.aadhaarVerified = status.isVerified;
          this.userProfile.aadhaarVerificationDate = status.verificationDate || null;
          this.userProfile.aadhaarNumber = status.aadhaarNumber || null;
          console.log('ProfilePage: KYC status updated from service:', status);
        }
      });

      this.userSubscription = this.userManagementService.getUserProfile(currentUserId).subscribe(
        async (profile) => {
          this.userProfile = profile;
          if (profile) {
            this.editForm = {
              name: profile.name,
              email: profile.email,
              phoneNumber: profile.phoneNumber
            };
            
            // Profile loaded successfully
          }
          this.loadUserSubscriptions(currentUserId);
        },
        (error) => {
          console.error('Error loading user profile:', error);
          this.showToast('Failed to load profile', 'error');
          this.isLoading = false;
        }
      );
    } catch (error) {
      console.error('Error loading user profile:', error);
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast(friendlyError.message, 'error');
      this.isLoading = false;
    }
  }

  private loadUserSubscriptions(userId: string) {
    // Load all services
    this.subscriptionService.getServices().subscribe(services => {
      this.allServices = services;
    });

    // Load user subscriptions
    this.subscriptionService.getUserSubscriptions(userId).subscribe(subscription => {
      if (subscription) {
        this.userSubscriptions = subscription.services;
      } else {
        this.userSubscriptions = [];
      }
      this.isLoading = false;
    });
  }

  // Check if user has a specific service
  hasService(serviceId: string): boolean {
    return this.userSubscriptions.some(service => service.id === serviceId && service.isPurchased);
  }

  // Get service status
  getServiceStatus(serviceId: string): 'locked' | 'unlocked' {
    return this.hasService(serviceId) ? 'unlocked' : 'locked';
  }

  // Get service by ID
  getServiceById(serviceId: string): Service | undefined {
    return this.allServices.find(service => service.id === serviceId);
  }

  startEditing() {
    this.isEditing = true;
  }

  cancelEditing() {
    if (this.userProfile) {
      this.editForm = {
        name: this.userProfile.name,
        email: this.userProfile.email,
        phoneNumber: this.userProfile.phoneNumber
      };
    }
    this.isEditing = false;
  }

  async saveProfile() {
    if (!this.userProfile) return;

    // Validate form
    if (!this.editForm.name || !this.editForm.email || !this.editForm.phoneNumber) {
      this.showToast('Please fill in all fields', 'error');
      return;
    }

    // Validate phone number
    if (!this.isValidPhoneNumber(this.editForm.phoneNumber)) {
      this.showToast('Please enter a valid phone number', 'error');
      return;
    }

    try {
      await this.userManagementService.updateUserProfile(this.userProfile.uid, {
        name: this.editForm.name,
        email: this.editForm.email,
        phoneNumber: this.editForm.phoneNumber
      });

      // Update local profile
      if (this.userProfile) {
        this.userProfile.name = this.editForm.name;
        this.userProfile.email = this.editForm.email;
        this.userProfile.phoneNumber = this.editForm.phoneNumber;
      }

      this.isEditing = false;
      this.showToast('Profile updated successfully', 'success');
    } catch (error) {
      console.error('Error updating profile:', error);
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast(friendlyError.message, 'error');
    }
  }

  startPasswordChange() {
    this.isChangingPassword = true;
    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };
  }

  cancelPasswordChange() {
    this.isChangingPassword = false;
    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };
  }

  async changePassword() {
    if (!this.userProfile) return;

    // Validate form
    if (!this.passwordForm.currentPassword || !this.passwordForm.newPassword || !this.passwordForm.confirmPassword) {
      this.showToast('Please fill in all password fields', 'error');
      return;
    }

    if (this.passwordForm.newPassword !== this.passwordForm.confirmPassword) {
      this.showToast('New passwords do not match', 'error');
      return;
    }

    if (this.passwordForm.newPassword.length < 6) {
      this.showToast('New password must be at least 6 characters', 'error');
      return;
    }

    try {
      // For now, we'll use the reset password functionality
      // In a real app, you'd want to verify current password first
      await this.authService.resetPassword(this.userProfile.email);
      
      this.isChangingPassword = false;
      this.showToast('Password reset link sent to your email', 'success');
    } catch (error) {
      console.error('Error changing password:', error);
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast(friendlyError.message, 'error');
    }
  }

  async deleteAccount() {
    const alert = await this.alertController.create({
      header: 'Delete Account',
      message: 'Are you sure you want to delete your account? This action cannot be undone and will permanently remove all your data.',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
          cssClass: 'secondary'
        },
        {
          text: 'Delete',
          role: 'destructive',
          cssClass: 'danger',
          handler: () => {
            this.confirmDeleteAccount();
          }
        }
      ]
    });

    await alert.present();
  }

  private async confirmDeleteAccount() {
    if (!this.userProfile) return;

    try {
      // Deactivate user account
      await this.userManagementService.deactivateUser(this.userProfile.uid);
      
      // Sign out user
      await this.authService.signOut();
      
      this.showToast('Account deleted successfully', 'success');
      
      // Redirect to login page
      // You might want to use Router to navigate
    } catch (error) {
      console.error('Error deleting account:', error);
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast(friendlyError.message, 'error');
    }
  }

  async signOut() {
    try {
      await this.authService.signOut();
      this.showToast('Signed out successfully', 'success');
      // You might want to use Router to navigate to login
    } catch (error) {
      console.error('Error signing out:', error);
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast(friendlyError.message, 'error');
    }
  }

  private isValidPhoneNumber(phone: string): boolean {
    const phoneRegex = /^[6-9]\d{9}$/;
    return phoneRegex.test(phone.replace(/\s/g, ''));
  }

  private async showToast(message: string, type: 'success' | 'error' | 'info') {
    const toast = await this.toastController.create({
      message: message,
      duration: 3000,
      position: 'top',
      color: type === 'success' ? 'success' : type === 'error' ? 'danger' : 'primary'
    });
    toast.present();
  }

  getAccountAge(): string {
    if (!this.userProfile?.createdAt) return 'N/A';
    
    const now = new Date();
    const created = new Date(this.userProfile.createdAt);
    const diffTime = Math.abs(now.getTime() - created.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) return '1 day';
    if (diffDays < 30) return `${diffDays} days`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months`;
    return `${Math.floor(diffDays / 365)} years`;
  }

  getLastLogin(): string {
    if (!this.userProfile?.lastLoginAt) return 'Never';
    
    const now = new Date();
    const lastLogin = new Date(this.userProfile.lastLoginAt);
    
    // Handle case where lastLoginAt might be in the future (timezone issues)
    if (lastLogin.getTime() > now.getTime()) {
      return 'Just now';
    }
    
    const diffTime = now.getTime() - lastLogin.getTime();
    const diffMinutes = Math.floor(diffTime / (1000 * 60));
    
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes} minutes ago`;
    if (diffMinutes < 1440) return `${Math.floor(diffMinutes / 60)} hours ago`;
    return `${Math.floor(diffMinutes / 1440)} days ago`;
  }
}
