import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { FirebaseAuthService } from '../../services/firebase-auth.service';
import { ErrorMessageService } from '../../services/error-message.service';
import { Router } from '@angular/router';
import { MenuController } from '@ionic/angular/common';
import { UserConsentComponent } from '../user-consent/user-consent.component';
import { KycVerificationComponent } from '../kyc-verification/kyc-verification.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule, UserConsentComponent, KycVerificationComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit {
  currentView: 'login' | 'register' | 'forgot-password' | 'consent' | 'kyc' = 'login';
  isLoading = false;

  // Form data
  loginData = {
    email: '',
    password: '',
    rememberMe: false
  };

  registerData = {
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    agreeToTerms: false,
    aadhaarNumber: '', // New field
    aadhaarVerified: false // New field
  };

  forgotPasswordData = {
    email: ''
  };

  // Password visibility
  showLoginPassword = false;
  showRegisterPassword = false;
  showConfirmPassword = false;

  // Toast notification
  toast = {
    show: false,
    type: 'info',
    title: '',
    message: ''
  };

  constructor(
    private authService: FirebaseAuthService,
    private errorMessageService: ErrorMessageService,
    private router: Router
  ) {
  }

  ngOnInit() {
    // Check if user is already logged in
    this.authService.isAuthenticated().subscribe(isAuth => {
      if (isAuth) {
        // Redirect to dashboard or show success message
        this.showToast('success', 'Already Logged In', 'You are already signed in to your account.');
      }
    });
  }

  // View Management
  showLogin() {
    this.currentView = 'login';
    this.resetForms();
  }

  showRegister() {
    this.currentView = 'register';
    this.resetForms();
  }

  showForgotPassword() {
    this.currentView = 'forgot-password';
    this.resetForms();
  }

  onClickTermsOfService(){
    this.router.navigate(['/terms']);
  }

  // Form Actions
  async onLogin() {
    if (!this.loginData.email || !this.loginData.password) {
      this.showToast('error', 'Validation Error', 'Please fill in all required fields.');
      return;
    }

    this.isLoading = true;
    try {
      await this.authService.signIn(this.loginData.email, this.loginData.password);
      this.showToast('success', 'Welcome Back!', 'You have successfully signed in to your account.');
      
      // Reset form
      this.loginData = { email: '', password: '', rememberMe: false };
      
      // TODO: Redirect to dashboard or main app
    } catch (error: any) {
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast('error', friendlyError.title, friendlyError.message);
    } finally {
      this.isLoading = false;
    }
  }

  async onRegister() {
    if (!this.registerData.name || !this.registerData.email || !this.registerData.password || !this.registerData.confirmPassword) {
      this.showToast('error', 'Validation Error', 'Please fill in all required fields.');
      return;
    }

    if (this.registerData.password !== this.registerData.confirmPassword) {
      this.showToast('error', 'Password Mismatch', 'Passwords do not match.');
      return;
    }

    if (!this.registerData.agreeToTerms) {
      this.showToast('error', 'Terms Agreement', 'Please agree to the Terms of Service and Privacy Policy.');
      return;
    }

    // Show consent screen first
    this.currentView = 'consent';
  }

  onConsentGiven() {
    // User agreed to KYC, proceed with registration
    this.currentView = 'kyc';
  }

  onConsentDeclined() {
    // User declined KYC, create limited account
    this.createLimitedAccount();
  }

  private async createLimitedAccount() {
    this.isLoading = true;
    try {
      // Create user without KYC verification
      await this.authService.signUp({
        name: this.registerData.name,
        email: this.registerData.email,
        phoneNumber: this.registerData.phoneNumber,
        password: this.registerData.password
      });
      
      this.showToast('success', 'Account Created!', 'Your account has been created with limited access. Complete KYC later for full access.');
      this.resetForms();
      setTimeout(() => this.showLogin(), 2000);
      
    } catch (error: any) {
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast('error', friendlyError.title, friendlyError.message);
    } finally {
      this.isLoading = false;
    }
  }

  onKycComplete(event: any) {
    if (event.success) {
      this.registerData.aadhaarNumber = event.data.aadhaar_number;
      this.registerData.aadhaarVerified = true;
      
      // Now create the full account with KYC
      this.createFullAccount();
    }
  }

  onKycFailed(errorMessage: string) {
    this.showToast('error', 'KYC Verification Failed', errorMessage);
    // Allow user to retry or go back
  }

  private async createFullAccount() {
    this.isLoading = true;
    try {
      // Create user with KYC verification
      await this.authService.signUp({
        name: this.registerData.name,
        email: this.registerData.email,
        phoneNumber: this.registerData.phoneNumber,
        password: this.registerData.password,
        aadhaarNumber: this.registerData.aadhaarNumber
      });
      
      this.showToast('success', 'Account Created Successfully!', 'Your account has been created with full KYC verification. Welcome to Travesting Money!');
      this.resetForms();
      setTimeout(() => this.showLogin(), 2000);
      
    } catch (error: any) {
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast('error', friendlyError.title, friendlyError.message);
    } finally {
      this.isLoading = false;
    }
  }

  async onForgotPassword() {
    if (!this.forgotPasswordData.email) {
      this.showToast('error', 'Validation Error', 'Please enter your email address.');
      return;
    }

    this.isLoading = true;
    try {
      await this.authService.resetPassword(this.forgotPasswordData.email);
      this.showToast('success', 'Reset Link Sent', 'A password reset link has been sent to your email address.');
      
      // Reset form
      this.forgotPasswordData.email = '';
      
      // Switch back to login view
      setTimeout(() => this.showLogin(), 3000);
    } catch (error: any) {
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast('error', friendlyError.title, friendlyError.message);
    } finally {
      this.isLoading = false;
    }
  }

  // Password Visibility Toggles
  toggleLoginPassword() {
    this.showLoginPassword = !this.showLoginPassword;
  }

  toggleRegisterPassword() {
    this.showRegisterPassword = !this.showRegisterPassword;
  }

  toggleConfirmPassword() {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  // Utility Methods
  passwordsMatch(): boolean {
    return this.registerData.password === this.registerData.confirmPassword;
  }

  resetForms() {
    this.loginData = { email: '', password: '', rememberMe: false };
    this.registerData = { 
      name: '', 
      email: '', 
      password: '', 
      confirmPassword: '', 
      agreeToTerms: false,
      aadhaarNumber: '',
      aadhaarVerified: false
    };
    this.forgotPasswordData = { email: '' };
    this.showLoginPassword = false;
    this.showRegisterPassword = false;
    this.showConfirmPassword = false;
  }

  // Toast Management
  showToast(type: 'success' | 'error' | 'info', title: string, message: string) {
    this.toast = {
      show: true,
      type,
      title,
      message
    };

    // Auto-hide after 5 seconds
    setTimeout(() => {
      this.hideToast();
    }, 5000);
  }

  hideToast() {
    this.toast.show = false;
  }

  getToastIcon(): string {
    switch (this.toast.type) {
      case 'success': return 'fas fa-check';
      case 'error': return 'fas fa-exclamation-triangle';
      case 'info': return 'fas fa-info-circle';
      default: return 'fas fa-info-circle';
    }
  }
}
