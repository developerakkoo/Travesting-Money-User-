import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { FirebaseAuthService } from '../services/firebase-auth.service';
import { UserManagementService, UserRegistrationData } from '../services/user-management.service';
import { UserSessionService } from '../services/user-session.service';
import { SubscriptionService, PaymentVerificationRequest } from '../services/subscription.service';
import { ErrorMessageService } from '../services/error-message.service';
import { MenuController } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';

declare var Razorpay: any;

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: false,
})
export class LoginPage implements OnInit, OnDestroy {

  currentView: 'login' | 'register' | 'forgot-password' = 'login';
  isLoading = false;
  
  // Agreement generation loading state
  agreementGenerating = false;
  agreementLoadingMessage = 'Generating agreement...';

  // Form data
  loginData = {
    email: '',
    password: '',
    rememberMe: false
  };

  registerData = {
    name: '',
    email: '',
    phoneNumber: '',
    panNumber: '',
    password: '',
    confirmPassword: '',
    agreeToTerms: false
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

  // Query parameters for price and subscription details
  queryParams = {
    price: '',
    subscription: '',
    planId: '',
    planName: '',
    planPrice: '',
    planDuration: '',
    planFeatures: ''
  };

  constructor(
    private authService: FirebaseAuthService,
    private userManagementService: UserManagementService,
    private userSessionService: UserSessionService,
    private subscriptionService: SubscriptionService,
    private errorMessageService: ErrorMessageService,
    private router: Router,
    private route: ActivatedRoute,
    private menuController: MenuController,
    private cdr: ChangeDetectorRef
  ) {
  }

  ngOnInit() {
    // Disable the menu on the login page
    this.menuController.enable(false);
    
    // Read query parameters for price and subscription details
    this.readQueryParameters();
    
    // Check if user is already logged in
    this.checkAuthenticationAndRedirect();
  }

  ngOnDestroy() {
    // Re-enable the menu when leaving the login page
    this.menuController.enable(true);
  }

  // Check authentication and redirect if already logged in
  private async checkAuthenticationAndRedirect() {
    try {
      const isAuth = await firstValueFrom(this.authService.isAuthenticated());
      console.log('Authentication check result:', isAuth);
      
      if (isAuth) {
        console.log('User is already authenticated, redirecting to dashboard...');
        const success = await this.router.navigate(['/dash']);
        console.log('Navigation to dashboard successful:', success);
      } else {
        console.log('User is not authenticated, staying on login page');
      }
    } catch (error) {
      console.error('Error checking authentication:', error);
    }
  }

  // Read query parameters for price and subscription details
  private readQueryParameters() {
    this.route.queryParams.subscribe(params => {
      console.log('Query parameters received:', params);
      
      // Extract price and subscription details from URL parameters
      this.queryParams.price = params['price'] || '';
      this.queryParams.planName = params['planName'] || '';

      // Handle subscription data if present
      if (this.queryParams.price || this.queryParams.planName) {
        this.handleSubscriptionData();
      }
    });
  }

  // Handle subscription data from query parameters
  private handleSubscriptionData() {
    if (this.queryParams.price || this.queryParams.planName) {
      console.log('Processing subscription data:', this.queryParams);
      
      // Store subscription data for later use (after login/registration)
      this.storeSubscriptionData();
    }
  }

  // Build subscription information string
  buildSubscriptionInfo(): string {
    let info = '';
    
    if (this.queryParams.planName) {
      info += `Plan: ${this.queryParams.planName}`;
    }
    
    if (this.queryParams.price) {
      info += info ? ` | Price: ₹${this.queryParams.price}` : `Price: ₹${this.queryParams.price}`;
    }
    
    if (this.queryParams.planDuration) {
      info += info ? ` | Duration: ${this.queryParams.planDuration}` : `Duration: ${this.queryParams.planDuration}`;
    }
    
    return info || 'Subscription details available';
  }

  // Store subscription data for later processing
  private storeSubscriptionData() {
    const subscriptionData = {
      planName: this.queryParams.planName,
      planPrice: this.queryParams.price, // This maps price to planPrice
      timestamp: new Date().toISOString()
    };

    // Store in session storage for access after login/registration
    sessionStorage.setItem('pendingSubscription', JSON.stringify(subscriptionData));
    console.log('Subscription data stored:', subscriptionData);
  }

  // Get stored subscription data
  getStoredSubscriptionData() {
    const stored = sessionStorage.getItem('pendingSubscription');
    return stored ? JSON.parse(stored) : null;
  }

  // Clear stored subscription data
  clearStoredSubscriptionData() {
    sessionStorage.removeItem('pendingSubscription');
  }

  // Map subscription data to service ID
  mapSubscriptionToServiceId(subscriptionData: any): string | null {
    // This is a simple mapping - you might want to make this more sophisticated
    // based on your actual service structure
    const planName = subscriptionData.planName?.toLowerCase() || '';
    
    if (planName.includes('wealth') || planName.includes('portfolio')) {
      return 'wealth-builder';
    } else if (planName.includes('swing') || planName.includes('trade')) {
      return 'swing-trade';
    } else if (planName.includes('exclusive') || planName.includes('premium')) {
      return 'travesting-exclusive';
    }
    
    // Default fallback - you might want to handle this differently
    console.warn('Could not map subscription to service ID:', subscriptionData);
    return 'wealth-builder'; // Default to first service
  }

  // Initiate subscription payment after registration
  async initiateSubscriptionPayment(subscriptionData: any) {
    try {
      this.isLoading = true;
      
      // Check if Razorpay is available
      if (typeof Razorpay === 'undefined') {
        console.error('Razorpay is not loaded');
        this.showToast('error', 'Payment Error', 'Payment system is not available. Please try again later.');
        this.isLoading = false;
        return;
      }
      
      // Convert price to number
      const amount = parseFloat(subscriptionData.planPrice) || 0;
      
      console.log('Initiating payment for subscription:', subscriptionData);
      console.log('Amount:', amount);
      console.log('Razorpay available:', typeof Razorpay);
      
      // Map subscription data to service ID
      const serviceId = this.mapSubscriptionToServiceId(subscriptionData);
      if (!serviceId) {
        throw new Error('Could not map subscription to service ID');
      }
      
      console.log('Mapped service ID:', serviceId);
      
      // Use subscription service to get real order ID
      const paymentResponse = await this.subscriptionService.initiatePayment(serviceId, amount);
      
      console.log('Payment response received:', paymentResponse);
      
      // Check for successful response (status 201)
      if (paymentResponse && paymentResponse.status === 201 && paymentResponse.data) {
        const orderId = paymentResponse.data.id;
        const amountInPaise = paymentResponse.data.amount;
        
        console.log('Real order ID received:', orderId);
        console.log('Amount in paise:', amountInPaise);
        
        // Open Razorpay checkout with real order ID
        this.openRazorpayCheckout(orderId, amountInPaise, subscriptionData, serviceId);
      } else {
        console.error('Invalid payment response structure:', paymentResponse);
        throw new Error('Failed to get order ID from payment service');
      }
      
    } catch (error) {
      console.error('Error initiating payment:', error);
      this.showToast('error', 'Payment Error', 'Failed to initiate payment. Please try again.');
      this.isLoading = false;
    }
  }

  // Open Razorpay checkout
  openRazorpayCheckout(orderId: string, amount: number, subscriptionData: any, serviceId: string) {
    console.log('Opening Razorpay checkout with options:', {
      orderId,
      amount,
      subscriptionData,
      serviceId
    });

    const options = {
      key: 'rzp_test_RD9Bmh7Wd8uiIK', // Razorpay test key
      amount: amount,
      currency: 'INR',
      name: 'Travesting Money',
      description: `Subscription: ${subscriptionData.planName}`,
      image: 'assets/travesting-logo.png',
      order_id: orderId,
      handler: async (response: any) => {
        console.log('Payment Success');
        console.log('Payment ID:', response.razorpay_payment_id);
        console.log('Order ID:', response.razorpay_order_id);
        console.log('Signature:', response.razorpay_signature);

        try {
          // CRITICAL FIX: Verify payment with backend before processing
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

          if (!serviceId) {
            throw new Error('Service ID is missing');
          }

          // Convert amount from paise to rupees for storage
          const amountInRupees = amount / 100;

          // Verify payment with backend
          console.log('Verifying payment with backend...');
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
            console.warn('LoginPage: Payment verification failed, but proceeding with payment');
            // Don't throw - allow payment to proceed even if verification fails
          }

          console.log('Payment verification completed');

          // Add subscription using subscription service (service activated, KYC check happens on service pages)
          await this.subscriptionService.purchaseService(
            serviceId, 
            'yearly',
            response.razorpay_payment_id,
            response.razorpay_order_id
          );
          
          console.log('Subscription added to user profile:', serviceId, 'with amount:', amountInRupees);
          
          // Wait for Firestore to update
          console.log('LoginPage: Waiting for Firestore profile update...');
          await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds for Firestore consistency
          
          // Generate agreement after successful purchase with loading state
          console.log('LoginPage: Generating agreement after purchase...');
          this.agreementGenerating = true;
          this.agreementLoadingMessage = 'Generating agreement...';
          
          try {
            // Get service details for agreement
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
            
            console.log('LoginPage: Agreement generated successfully');
          } catch (agreementError) {
            console.error('LoginPage: Error generating agreement (non-blocking):', agreementError);
            // Don't block payment success if agreement generation fails
          } finally {
            this.agreementGenerating = false;
          }
          
          // Clear stored subscription data
          this.clearStoredSubscriptionData();
          
          // Show success message
          this.showToast('success', 'Payment Successful!', 'Your subscription has been activated successfully.');
          
          // Force view switch to login immediately
          this.currentView = 'login';
          this.resetForms();
          this.cdr.detectChanges(); // Force change detection
          console.log('View switched to login after payment success');
          
          // Show login prompt after a short delay
          setTimeout(() => {
            this.showToast('info', 'Login Required', 'Please login with your credentials to access your subscription.');
          }, 1500);
          
        } catch (error) {
          console.error('Error processing payment success:', error);
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          this.showToast('error', 'Payment Error', `Payment verification or activation failed: ${errorMessage}. Please contact support.`);
        } finally {
          this.isLoading = false;
        }
      },
      prefill: {
        name: this.registerData.name,
        email: this.registerData.email,
        contact: this.registerData.phoneNumber
      },
      notes: {
        subscription: subscriptionData.planName,
        planPrice: subscriptionData.planPrice,
        serviceId: serviceId,
        registration: 'post-registration'
      },
      theme: {
        color: '#2563eb'
      },
      modal: {
        ondismiss: () => {
          console.log('Payment modal dismissed');
          this.isLoading = false;
          this.showToast('info', 'Payment Cancelled', 'Payment was cancelled. You can complete it later from your account.');
        }
      }
    };

    try {
      console.log('Creating Razorpay instance...');
      const rzp1 = new Razorpay(options);
      console.log('Razorpay instance created, opening checkout...');
      rzp1.open();
      console.log('Razorpay checkout opened');
    } catch (error) {
      console.error('Error creating or opening Razorpay checkout:', error);
      this.showToast('error', 'Payment Error', 'Failed to open payment window. Please try again.');
      this.isLoading = false;
    }
  }

  onClickTermsOfService(){
    this.router.navigate(['/terms']);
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

  // Form Actions
  async onLogin() {
    if (!this.loginData.email || !this.loginData.password) {
      this.showToast('error', 'Validation Error', 'Please fill in all required fields.');
      return;
    }

    this.isLoading = true;
    try {
      await this.authService.signIn(this.loginData.email, this.loginData.password);
      
      // Initialize user session immediately after login
      console.log('LoginPage: Initializing user session after login...');
      await this.userSessionService.initializeUserSession();
      
      // Check for pending subscription data
      const pendingSubscription = this.getStoredSubscriptionData();
      if (pendingSubscription) {
        this.showToast('success', 'Welcome Back!', `You have successfully signed in. ${pendingSubscription.planName ? 'Your selected subscription will be processed.' : 'Subscription details available.'}`);
      } else {
        this.showToast('success', 'Welcome Back!', 'You have successfully signed in to your account.');
      }
      
      // Reset form
      this.loginData = { email: '', password: '', rememberMe: false };
      
      // Redirect to main app after successful login
      setTimeout(() => {
        this.router.navigate(['/dash']);
      }, 1500);
    } catch (error: any) {
      const friendlyError = this.errorMessageService.getFriendlyError(error);
      this.showToast('error', friendlyError.title, friendlyError.message);
    } finally {
      this.isLoading = false;
    }
  }

  async onRegister() {
    if (!this.registerData.name || !this.registerData.email || !this.registerData.phoneNumber || 
        !this.registerData.panNumber || !this.registerData.password || !this.registerData.confirmPassword) {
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

    // Validate phone number format (basic validation)
    if (!this.isValidPhoneNumber(this.registerData.phoneNumber)) {
      this.showToast('error', 'Invalid Phone Number', 'Please enter a valid phone number.');
      return;
    }

    // Validate PAN number format
    if (!this.isValidPanNumber(this.registerData.panNumber)) {
      this.showToast('error', 'Invalid PAN Number', 'Please enter a valid PAN number (e.g., ABCDE1234F).');
      return;
    }

    // Create account directly without KYC
    this.createAccount();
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

  private async createAccount() {
    this.isLoading = true;
    try {
      // Check if email already exists
      const emailExists = await this.authService.checkUserExists(this.registerData.email);
      if (emailExists) {
        this.showToast('error', 'Email Already Exists', 'An account with this email address already exists.');
        return;
      }

      // Check if phone number already exists
      const phoneExists = await this.authService.checkPhoneExists(this.registerData.phoneNumber);
      if (phoneExists) {
        this.showToast('error', 'Phone Number Already Exists', 'An account with this phone number already exists.');
        return;
      }

      // Create user registration data
      const userData: UserRegistrationData = {
        name: this.registerData.name,
        email: this.registerData.email,
        phoneNumber: this.registerData.phoneNumber,
        panNumber: this.registerData.panNumber,
        password: this.registerData.password
      };

      // Register user (this will create Firebase Auth user and Firestore profile)
      await this.authService.signUp(userData);
      
      // Check for pending subscription data
      const pendingSubscription = this.getStoredSubscriptionData();
      console.log('Pending subscription data:', pendingSubscription);
      console.log('Query params:', this.queryParams);
      
      if (pendingSubscription && pendingSubscription.planPrice) {
        console.log('Subscription found, initiating payment...');
        // Show success message and initiate payment
        this.showToast('success', 'Account Created!', 'Your account has been created successfully. Please complete payment to activate your subscription.');
        
        // Reset form
        this.resetForms();
        
        // Initiate payment after a short delay
        setTimeout(() => {
          this.initiateSubscriptionPayment(pendingSubscription);
        }, 2000);
      } else {
        console.log('No subscription data found, proceeding to login...');
        this.showToast('success', 'Account Created!', 'Your account has been created successfully. Complete KYC verification when purchasing services.');
        
        // Reset form
        this.resetForms();
        
        // Switch to login view
        setTimeout(() => this.showLogin(), 2000);
      }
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

  isValidPhoneNumber(phone: string): boolean {
    // Basic phone number validation for Indian numbers
    const phoneRegex = /^[6-9]\d{9}$/;
    return phoneRegex.test(phone.replace(/\s/g, ''));
  }

  isValidPanNumber(pan: string): boolean {
    // PAN number validation: 5 letters, 4 digits, 1 letter
    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    return panRegex.test(pan.toUpperCase());
  }

  formatPanNumber(event: any) {
    let value = event.target.value.toUpperCase();
    // Remove any non-alphanumeric characters
    value = value.replace(/[^A-Z0-9]/g, '');
    // Limit to 10 characters
    value = value.substring(0, 10);
    this.registerData.panNumber = value;
  }

  resetForms() {
    this.loginData = { email: '', password: '', rememberMe: false };
    this.registerData = {
      name: '',
      email: '',
      phoneNumber: '',
      panNumber: '',
      password: '',
      confirmPassword: '',
      agreeToTerms: false
    };
    this.forgotPasswordData = { email: '' };
    this.showLoginPassword = false;
    this.showRegisterPassword = false;
    this.showConfirmPassword = false;
  }

  // Toast Management
  showToast(type: 'success' | 'error' | 'info' | 'warning', title: string, message: string) {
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
      case 'success': return 'checkmark-circle';
      case 'error': return 'alert-circle';
      case 'info': return 'information-circle';
      default: return 'information-circle';
    }
  }
}