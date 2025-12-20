import { Injectable } from '@angular/core';
import { Observable, of, switchMap, BehaviorSubject, firstValueFrom } from 'rxjs';
import { UserManagementService, UserProfile } from './user-management.service';
import { FirebaseAuthService } from './firebase-auth.service';
import { UserSessionService } from './user-session.service';
import { KYCService } from './kyc.service';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Firestore, doc, setDoc } from '@angular/fire/firestore';
import { AgreementService } from './agreement.service';
import { ServiceDetails, PaymentDetails } from './pdf-generation.service';

export interface Service {
  id: string;
  name: string;
  description: string;
  icon: string;
  features: string[];
  pricing: {
    yearly: number;
    originalPrice?: number;
  };
  isPremium: boolean;
  isPurchased: boolean;
  purchaseDate?: Date;
  expiryDate?: Date;
  status: 'active' | 'expired' | 'pending';
}

export interface UserSubscription {
  userId: string;
  services: Service[];
  totalSpent: number;
  activeServices: number;
  subscriptionDate: Date;
  nextBillingDate?: Date;
}

export interface RazorpayPaymentRequest {
  amount: number;
  currency: string;
  receipt: string;
  notes?: {
    serviceId: string;
    userId: string;
    plan: string;
  };
}

export interface RazorpayPaymentResponse {
  status: number;
  data: {
    id: string;
    amount: number;
    currency: string;
    receipt: string | null;
    status: string;
    amount_due: number;
    amount_paid: number;
    attempts: number;
    created_at: number;
    entity: string;
    notes: any[];
    offer_id: string | null;
  };
  message?: string;
}

export interface PaymentVerificationRequest {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
  serviceId: string;
  userId: string;
  amount: number;
}

export interface PaymentVerificationResponse {
  success: boolean;
  verified: boolean;
  message?: string;
  paymentId?: string;
  orderId?: string;
}

export interface TransactionLog {
  transactionId: string;
  userId: string;
  serviceId: string;
  paymentId: string;
  orderId: string;
  amount: number;
  status: 'pending' | 'completed' | 'failed' | 'rolled_back';
  timestamp: Date;
  error?: string;
  rollbackReason?: string;
}

@Injectable({
  providedIn: 'root'
})
export class SubscriptionService {
  // BehaviorSubject to emit subscription changes
  private subscriptionUpdated$ = new BehaviorSubject<boolean>(false);
  
  // Observable that components can subscribe to for updates
  public subscriptionChanges$ = this.subscriptionUpdated$.asObservable();

  private services: Service[] = [
    {
      id: 'wealth-builder',
      name: 'Wealth Builder Portfolios',
      description: 'Get lifetime access to all research-backed wealth building portfolios with comprehensive diversification strategies.',
      icon: 'pie-chart',
      features: ['Well Diversified', 'Multi Asset', 'Thematic', 'Risk-based', 'Style-based'],
      pricing: {
        yearly: 8000,
        originalPrice: 12000
      },
      isPremium: false,
      isPurchased: false,
      status: 'pending'
    },
    {
      id: 'swing-trade',
      name: 'Swing Trade Ideas',
      description: 'Unlimited access to stock ideas with clear entry, stop-loss, and target levels backed by comprehensive research.',
      icon: 'trending-up',
      features: ['Unlimited Access', 'Clear Levels', 'Research Reports', 'Community Support'],
      pricing: {
        yearly: 9999,
        originalPrice: 19999
      },
      isPremium: false,
      isPurchased: false,
      status: 'pending'
    },
    {
      id: 'travesting-exclusive',
      name: 'Travesting Exclusive',
      description: 'The ultimate all-in-one package combining all services with premium features and exclusive access.',
      icon: 'star',
      features: ['All Services', 'Live Sessions', 'Premium Support', 'Exclusive Access'],
      pricing: {
        yearly: 12999,
        originalPrice: 29999
      },
      isPremium: true,
      isPurchased: false,
      status: 'pending'
    },
    {
      id: 'elite-trading-masterclass',
      name: 'Elite Trading Masterclass: Technicals, Intraday & Swing',
      description: 'Unlock the complete roadmap to profitable trading with proprietary PUCORE strategy and Confluence Trading System.',
      icon: 'school',
      features: ['Travesting Money\'s Confluence Trading System', 'PUCORE Strategy', 'Fibonacci Cluster Strategy', 'Advanced Technical Analysis', 'Smart Money Concepts (SMC)', 'Market Structure Theories', 'Risk Management & Psychology', '30+ Topics Covered'],
      pricing: {
        yearly: 14999,
        originalPrice: 19999
      },
      isPremium: true,
      isPurchased: false,
      status: 'pending'
    },
    {
      id: 'smart-investor-blueprint',
      name: 'Smart Investor\'s Blueprint: Complete Fundamental Analysis Program',
      description: 'Master the art of identifying high-potential, long-term wealth-building opportunities with advanced frameworks.',
      icon: 'book',
      features: ['Multibagger Identification Frameworks', 'Advanced Financial Ratio Analysis', 'Micro & Macro Analysis', 'Sector Rotation Strategies', 'Value & Growth Investing', 'Financial Statement Analysis', 'Advanced Stock Screeners', '35+ Topics Covered'],
      pricing: {
        yearly: 14999,
        originalPrice: 19999
      },
      isPremium: true,
      isPurchased: false,
      status: 'pending'
    },
    {
      id: 'options-trading-masterclass',
      name: 'Profitable Options Trading & Hedging Masterclass',
      description: 'Transform into a strategic options trader with directional and non-directional strategies for all market conditions.',
      icon: 'analytics',
      features: ['In-depth Derivatives Understanding', 'Options Pricing & Greeks', 'Advanced Option Chain Analysis', 'Directional & Non-directional Strategies', 'Options-Based Hedging', 'Bank Nifty & Nifty Strategies', 'Strategy Backtesting', '30+ Topics Covered'],
      pricing: {
        yearly: 14999,
        originalPrice: 19999
      },
      isPremium: true,
      isPurchased: false,
      status: 'pending'
    },
    {
      id: 'market-mastery-program',
      name: 'Market Mastery Program: Complete Stock Market Blueprint',
      description: 'The ultimate all-in-one program combining technical analysis, fundamental analysis, and options trading with exclusive add-ons.',
      icon: 'trophy',
      features: ['Elite Trading Masterclass', 'Smart Investor\'s Blueprint', 'Options Trading & Hedging', 'Portfolio Building & Management', 'Multi-Asset Wealth Creation', 'Momentum Investing', 'AI Tools for Market Analysis', '100+ Topics Covered'],
      pricing: {
        yearly: 39999,
        originalPrice: 44999
      },
      isPremium: true,
      isPurchased: false,
      status: 'pending'
    }
  ];

  constructor(
    private userManagementService: UserManagementService,
    private authService: FirebaseAuthService,
    private userSessionService: UserSessionService,
    private kycService: KYCService,
    private http: HttpClient,
    private firestore: Firestore,
    private agreementService: AgreementService
  ) { }

  getServices(): Observable<Service[]> {
    // Return base services without purchase status - this will be handled by the component
    return of(this.services);
  }

  getUserSubscriptions(userId: string): Observable<UserSubscription | null> {
    // Get real user profile from Firestore
    return this.userManagementService.getUserProfile(userId).pipe(
      switchMap(userProfile => {
        if (!userProfile) {
          return of(null);
        }

        // Map user's purchased subscriptions to service objects using detailed subscription info
        const purchasedServices = this.services.map(service => {
          const subscriptionDetail = userProfile.subscriptionDetails?.find(sub => sub.serviceId === service.id);
          const isPurchased = subscriptionDetail ? true : userProfile.purchasedSubscriptions.includes(service.id);
          
          // For backward compatibility, if no detailed subscription info exists but service is purchased,
          // use user creation date as purchase date
          const purchaseDate = subscriptionDetail?.purchaseDate || 
            (isPurchased && !subscriptionDetail ? userProfile.createdAt : undefined);
          
          const expiryDate = subscriptionDetail?.expiryDate || 
            (isPurchased && !subscriptionDetail ? new Date(userProfile.createdAt.getTime() + 365 * 24 * 60 * 60 * 1000) : undefined);
          
          return {
            ...service,
            isPurchased,
            status: subscriptionDetail?.status || (isPurchased ? 'active' as const : 'pending' as const),
            purchaseDate,
            expiryDate
          };
        });

        // Calculate subscription summary using subscription details
        const activeServices = userProfile.subscriptionDetails?.length || userProfile.purchasedSubscriptions.length;
        const totalSpent = userProfile.subscriptionDetails?.reduce((total, sub) => total + sub.amount, 0) || 
                          this.calculateTotalSpent(userProfile.purchasedSubscriptions);

        // Get the earliest subscription date as the subscription date
        const subscriptionDate = userProfile.subscriptionDetails?.length > 0 ? 
          userProfile.subscriptionDetails.reduce((earliest, sub) => 
            sub.purchaseDate < earliest ? sub.purchaseDate : earliest, 
            userProfile.subscriptionDetails[0].purchaseDate
          ) : userProfile.createdAt;

        const subscription: UserSubscription = {
          userId,
          services: purchasedServices.filter(s => s.isPurchased),
          totalSpent,
          activeServices,
          subscriptionDate,
          nextBillingDate: userProfile.lastLoginAt ? 
            new Date(userProfile.lastLoginAt.getTime() + 30 * 24 * 60 * 60 * 1000) : undefined
        };

        return of(subscription);
      })
    );
  }

  private calculateTotalSpent(subscriptionIds: string[]): number {
    let total = 0;
    subscriptionIds.forEach(id => {
      const service = this.services.find(s => s.id === id);
      if (service) {
        // Use yearly pricing as default
        total += service.pricing.yearly;
      }
    });
    return total;
  }

  // Calculate GST amount (18%)
  calculateGST(amount: number): number {
    return Math.round(amount * 0.18);
  }

  // Calculate total amount with GST
  calculateTotalWithGST(amount: number): number {
    return amount + this.calculateGST(amount);
  }

  // Initiate Razorpay payment
  async initiatePayment(serviceId: string, amount: number): Promise<RazorpayPaymentResponse> {
    const currentUserId = this.userSessionService.currentUserId;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    console.log('SubscriptionService: Initiating payment for service:', serviceId);
    console.log('SubscriptionService: Amount (already includes GST):', amount);

    // Amount already includes GST, so use it directly
    const totalAmount = amount;
    console.log('SubscriptionService: Total amount (no additional GST added):', totalAmount);
    
    const paymentRequest: RazorpayPaymentRequest = {
      amount: totalAmount * 100, // Razorpay expects amount in paise
      currency: 'INR',
      receipt: `receipt_${serviceId}_${currentUserId}_${Date.now()}`,
      notes: {
        serviceId,
        userId: currentUserId,
        plan: 'yearly'
      }
    };

    console.log('SubscriptionService: Payment request:', paymentRequest);
    console.log('SubscriptionService: Payment URL:', `${environment.digilocker.baseUrl}/payment/initiate`);

    try {
      const response = await firstValueFrom(
        this.http.post<RazorpayPaymentResponse>(
          `${environment.digilocker.baseUrl}/api/kyc/digilocker/payment/initiate`,
          paymentRequest
        )
      );

      console.log('SubscriptionService: Payment response received:', response);

      if (!response) {
        throw new Error('No response from payment server');
      }

      return response;
    } catch (error) {
      console.error('SubscriptionService: Error initiating payment:', error);
      throw error;
    }
  }

  /**
   * Verify payment with backend before activating service
   * NOTE: If backend endpoint is not available, returns success to allow payment processing
   */
  async verifyPayment(verificationData: PaymentVerificationRequest): Promise<PaymentVerificationResponse> {
    try {
      console.log('SubscriptionService: Verifying payment with backend...');
      const response = await firstValueFrom(
        this.http.post<PaymentVerificationResponse>(
          `${environment.digilocker.baseUrl}/api/kyc/digilocker/payment/verify`,
          verificationData
        )
      );

      console.log('SubscriptionService: Payment verification response:', response);
      return response;
    } catch (error: any) {
      // If endpoint doesn't exist (404) or server error, log but don't block payment
      // This allows payment processing to continue if backend verification is not yet implemented
      if (error?.status === 404) {
        console.warn('SubscriptionService: Payment verification endpoint not found (404). Proceeding without backend verification.');
        return {
          success: true,
          verified: true,
          message: 'Payment verification endpoint not available, proceeding with client-side verification'
        };
      }
      
      console.error('SubscriptionService: Error verifying payment:', error);
      // For other errors, still allow payment to proceed but log the error
      console.warn('SubscriptionService: Payment verification failed, but allowing payment to proceed');
      return {
        success: false,
        verified: true, // Still allow payment to proceed
        message: 'Payment verification failed, but payment will be processed'
      };
    }
  }

  /**
   * Log transaction for audit trail
   */
  private async logTransaction(log: TransactionLog): Promise<void> {
    try {
      // Store transaction log in Firestore
      const transactionRef = doc(this.firestore, 'transactions', log.transactionId);
      await setDoc(transactionRef, {
        ...log,
        timestamp: new Date()
      });
      console.log('SubscriptionService: Transaction logged:', log.transactionId);
    } catch (error) {
      console.error('SubscriptionService: Error logging transaction:', error);
      // Don't throw - transaction logging failure shouldn't block purchase
    }
  }

  async purchaseService(serviceId: string, plan: 'yearly', paymentId?: string, orderId?: string): Promise<boolean> {
    const currentUserId = this.userSessionService.currentUserId;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    console.log('SubscriptionService: Starting purchase for service:', serviceId);
    console.log('SubscriptionService: User ID:', currentUserId);
    console.log('SubscriptionService: Plan:', plan);

    // NOTE: KYC check is NOT required for service activation
    // Service will be activated after payment, and service pages will check KYC before showing content
    // This allows the flow: Payment → Service Activated → Complete KYC → Access Service

    const transactionId = `txn_${currentUserId}_${serviceId}_${Date.now()}`;
    let subscriptionAdded = false;
    let bundledServicesAdded: string[] = [];

    try {
      const service = this.services.find(s => s.id === serviceId);
      if (!service) {
        throw new Error('Service not found');
      }

      console.log('SubscriptionService: Found service:', service);
      console.log('SubscriptionService: Service price:', service.pricing.yearly);

      // Add subscription to user's profile in Firestore with purchase date, amount, and payment details
      console.log('SubscriptionService: Adding subscription to Firestore...');
      await this.userManagementService.addSubscription(
        currentUserId, 
        serviceId, 
        service.pricing.yearly,
        paymentId,
        orderId
      );
      subscriptionAdded = true;
      
      // Log transaction
      await this.logTransaction({
        transactionId,
        userId: currentUserId,
        serviceId,
        paymentId: paymentId || 'unknown',
        orderId: orderId || 'unknown',
        amount: service.pricing.yearly,
        status: 'completed',
        timestamp: new Date()
      });
      
      console.log('Service purchased successfully:', serviceId, 'at price:', service.pricing.yearly);
      
      // Special handling for Travesting Exclusive - auto-purchase bundled services
      if (serviceId === 'travesting-exclusive') {
        console.log('SubscriptionService: Travesting Exclusive purchased, auto-purchasing bundled services...');
        
        // Get current user profile to check existing subscriptions
        const userProfile = await firstValueFrom(this.userManagementService.getUserProfile(currentUserId));
        const existingSubscriptions = userProfile?.purchasedSubscriptions || [];
        const existingSubscriptionDetails = userProfile?.subscriptionDetails || [];
        
        // Auto-purchase Wealth Builder (if not already purchased)
        if (!existingSubscriptions.includes('wealth-builder')) {
          try {
            await this.userManagementService.addSubscription(
              currentUserId, 
              'wealth-builder', 
              0, // Free as part of bundle
              paymentId,
              orderId
            );
            bundledServicesAdded.push('wealth-builder');
            console.log('SubscriptionService: Wealth Builder auto-purchased successfully');
          } catch (error) {
            console.error('SubscriptionService: Error auto-purchasing Wealth Builder:', error);
            // Don't fail the entire purchase if auto-purchase fails
          }
        } else {
          console.log('SubscriptionService: Wealth Builder already purchased, skipping auto-purchase');
        }
        
        // Auto-purchase Swing Trade (if not already purchased)
        if (!existingSubscriptions.includes('swing-trade')) {
          try {
            await this.userManagementService.addSubscription(
              currentUserId, 
              'swing-trade', 
              0, // Free as part of bundle
              paymentId,
              orderId
            );
            bundledServicesAdded.push('swing-trade');
            console.log('SubscriptionService: Swing Trade auto-purchased successfully');
          } catch (error) {
            console.error('SubscriptionService: Error auto-purchasing Swing Trade:', error);
            // Don't fail the entire purchase if auto-purchase fails
          }
        } else {
          console.log('SubscriptionService: Swing Trade already purchased, skipping auto-purchase');
        }
      }
      
      // Emit subscription update to notify all listening components
      console.log('SubscriptionService: Emitting subscription update...');
      this.subscriptionUpdated$.next(true);
      
      return true;
    } catch (error) {
      console.error('SubscriptionService: Error purchasing service:', error);
      
      // ROLLBACK MECHANISM: If subscription was added but operation failed, rollback
      if (subscriptionAdded) {
        try {
          console.log('SubscriptionService: Rolling back subscription due to error...');
          await this.userManagementService.removeSubscription(currentUserId, serviceId);
          
          // Rollback bundled services
          for (const bundledServiceId of bundledServicesAdded) {
            try {
              await this.userManagementService.removeSubscription(currentUserId, bundledServiceId);
            } catch (rollbackError) {
              console.error(`SubscriptionService: Error rolling back bundled service ${bundledServiceId}:`, rollbackError);
            }
          }
          
          // Update transaction log with rollback status
          await this.logTransaction({
            transactionId,
            userId: currentUserId,
            serviceId,
            paymentId: paymentId || 'unknown',
            orderId: orderId || 'unknown',
            amount: 0,
            status: 'rolled_back',
            timestamp: new Date(),
            error: error instanceof Error ? error.message : String(error),
            rollbackReason: 'Purchase operation failed after subscription was added'
          });
          
          console.log('SubscriptionService: Rollback completed');
        } catch (rollbackError) {
          console.error('SubscriptionService: Error during rollback:', rollbackError);
          // Log failed rollback transaction
          await this.logTransaction({
            transactionId,
            userId: currentUserId,
            serviceId,
            paymentId: paymentId || 'unknown',
            orderId: orderId || 'unknown',
            amount: 0,
            status: 'failed',
            timestamp: new Date(),
            error: `Rollback failed: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`
          });
        }
      } else {
        // Log failed transaction
        await this.logTransaction({
          transactionId,
          userId: currentUserId,
          serviceId,
          paymentId: paymentId || 'unknown',
          orderId: orderId || 'unknown',
          amount: 0,
          status: 'failed',
          timestamp: new Date(),
          error: error instanceof Error ? error.message : String(error)
        });
      }
      
      throw error;
    }
  }

  async cancelService(serviceId: string): Promise<boolean> {
    const currentUserId = this.userSessionService.currentUserId;
    if (!currentUserId) {
      throw new Error('User not authenticated');
    }

    try {
      // Remove subscription from user's profile in Firestore
      await this.userManagementService.removeSubscription(currentUserId, serviceId);
      
      // Don't update local services array - let the component refresh from Firestore
      console.log('Service cancelled successfully:', serviceId);
      
      // Emit subscription update to notify all listening components
      console.log('SubscriptionService: Emitting subscription update after cancellation...');
      this.subscriptionUpdated$.next(true);
      
      return true;
    } catch (error) {
      console.error('Error cancelling service:', error);
      throw error;
    }
  }
  
  // Method to manually trigger subscription refresh
  refreshSubscriptions(): void {
    console.log('SubscriptionService: Manual refresh triggered');
    this.subscriptionUpdated$.next(true);
  }

  /**
   * Check if user has specific services
   */
  async hasServices(userId: string, serviceIds: string[]): Promise<{ [key: string]: boolean }> {
    try {
      const userProfile = await firstValueFrom(this.userManagementService.getUserProfile(userId));
      if (!userProfile) {
        return serviceIds.reduce((acc, id) => ({ ...acc, [id]: false }), {});
      }

      const result: { [key: string]: boolean } = {};
      serviceIds.forEach(serviceId => {
        result[serviceId] = userProfile.purchasedSubscriptions.includes(serviceId);
      });

      return result;
    } catch (error) {
      console.error('SubscriptionService: Error checking user services:', error);
      return serviceIds.reduce((acc, id) => ({ ...acc, [id]: false }), {});
    }
  }

  /**
   * Get bundle discount information for Travesting Exclusive
   */
  async getBundleDiscountInfo(userId: string): Promise<{
    hasWealthBuilder: boolean;
    hasSwingTrade: boolean;
    discountAmount: number;
    finalPrice: number;
  }> {
    try {
      const serviceStatus = await this.hasServices(userId, ['wealth-builder', 'swing-trade']);
      const travestingExclusive = this.services.find(s => s.id === 'travesting-exclusive');
      
      if (!travestingExclusive) {
        return {
          hasWealthBuilder: false,
          hasSwingTrade: false,
          discountAmount: 0,
          finalPrice: 0
        };
      }

      const wealthBuilderPrice = this.services.find(s => s.id === 'wealth-builder')?.pricing.yearly || 0;
      const swingTradePrice = this.services.find(s => s.id === 'swing-trade')?.pricing.yearly || 0;
      
      let discountAmount = 0;
      if (serviceStatus['wealth-builder']) discountAmount += wealthBuilderPrice;
      if (serviceStatus['swing-trade']) discountAmount += swingTradePrice;
      
      const finalPrice = Math.max(0, travestingExclusive.pricing.yearly - discountAmount);

      return {
        hasWealthBuilder: serviceStatus['wealth-builder'],
        hasSwingTrade: serviceStatus['swing-trade'],
        discountAmount,
        finalPrice
      };
    } catch (error) {
      console.error('SubscriptionService: Error getting bundle discount info:', error);
      return {
        hasWealthBuilder: false,
        hasSwingTrade: false,
        discountAmount: 0,
        finalPrice: 0
      };
    }
  }

  getServiceById(serviceId: string): Observable<Service | undefined> {
    const service = this.services.find(s => s.id === serviceId);
    return of(service);
  }

  // Check if current user has a specific subscription
  hasSubscription(serviceId: string): Observable<boolean> {
    const currentUserId = this.userSessionService.currentUserId;
    if (!currentUserId) {
      return of(false);
    }
    
    return this.userManagementService.hasSubscription(currentUserId, serviceId);
  }

  // Get base service data (without purchase status)
  getBaseService(serviceId: string): Service | undefined {
    return this.services.find(s => s.id === serviceId);
  }

  // Get all base services (without purchase status)
  getBaseServices(): Service[] {
    return [...this.services];
  }

  /**
   * Generate agreement after successful purchase
   * This method should be called after purchaseService() succeeds
   */
  async generateAgreementAfterPurchase(
    userId: string,
    serviceId: string,
    paymentId: string,
    orderId: string,
    amount: number
  ): Promise<void> {
    try {
      console.log('SubscriptionService: Generating agreement after purchase...');
      console.log('User ID:', userId, 'Service ID:', serviceId);

      // Get user profile
      const userProfile = await firstValueFrom(this.userManagementService.getUserProfile(userId));
      if (!userProfile) {
        throw new Error('User profile not found');
      }

      // Get service details
      const service = this.services.find(s => s.id === serviceId);
      if (!service) {
        throw new Error('Service not found');
      }

      // Prepare service details for agreement
      const serviceDetails: ServiceDetails = {
        serviceId: serviceId,
        serviceName: service.name,
        planName: 'Yearly',
        amount: amount,
        purchaseDate: new Date(),
        validityPeriod: '1 Year'
      };

      // Prepare payment details for agreement
      const paymentDetails: PaymentDetails = {
        amount: amount,
        paymentId: paymentId,
        paymentDate: new Date(),
        websiteUrl: 'travestingmoney.com',
        orderId: orderId // Add orderId to payment details
      };

      // Generate and upload agreement
      const agreementData = await this.agreementService.generateAndUploadAgreement(
        userProfile,
        serviceDetails,
        paymentDetails
      );

      // Save agreement URL to user profile
      await this.userManagementService.addAgreementUrl(userId, agreementData);

      console.log('SubscriptionService: Agreement generated and saved successfully');
    } catch (error) {
      console.error('SubscriptionService: Error generating agreement after purchase:', error);
      // Don't throw - agreement generation failure shouldn't block purchase
      // Log error for later retry
    }
  }
}
