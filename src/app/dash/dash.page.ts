import { Component, OnInit, OnDestroy } from '@angular/core';
import { FirebaseAuthService } from '../services/firebase-auth.service';
import { UserManagementService, UserProfile } from '../services/user-management.service';
import { SubscriptionService, Service } from '../services/subscription.service';
import { UserSessionService } from '../services/user-session.service';
import { SessionInitializationService } from '../services/session-initialization.service';
import { StockPriceService, StockPrice } from '../services/stock-price.service';
import { StockRecommendationsService, StockRecommendation } from '../services/stock-recommendations.service';
import { Observable, combineLatest, of, forkJoin } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { MenuController, AlertController } from '@ionic/angular';


// StockRecommendation interface is now imported from the service


@Component({
  selector: 'app-dash',
  templateUrl: './dash.page.html',
  styleUrls: ['./dash.page.scss'],
  standalone: false
})
export class DashPage implements OnInit, OnDestroy {
  userProfile$: Observable<UserProfile | null> = of(null);
  userSubscriptions$: Observable<Service[]> = of([]);
  stockRecommendations$: Observable<StockRecommendation[]> = of([]);
  
  currentUserId: string | null = null;
  isLoading = true;
  private subscriptionChangeSubscription: any;

  // Stock recommendations are now fetched from Firestore in real-time

  constructor(
    private authService: FirebaseAuthService,
    private userManagementService: UserManagementService,
    private subscriptionService: SubscriptionService,
    private userSessionService: UserSessionService,
    private sessionInitService: SessionInitializationService,
    private stockPriceService: StockPriceService,
    private stockRecommendationsService: StockRecommendationsService,
    private menuController: MenuController,
    private alertController: AlertController
  ) {
    this.menuController.enable(true);
    this.initializeDashboard();
    
    // Subscribe to subscription changes for real-time updates
    this.subscriptionChangeSubscription = this.subscriptionService.subscriptionChanges$.subscribe(updated => {
      if (updated && this.currentUserId) {
        console.log('DashPage: Subscription changed, reinitializing dashboard...');
        this.initializeDashboard();
      }
    });
  }

  private async initializeDashboard() {
    try {
      console.log('DashPage: Starting initialization...');
      
      // Check Firebase auth state directly first
      const firebaseUser = this.authService.getCurrentUser();
      console.log('DashPage: Firebase user check:', firebaseUser?.uid);
      
      if (!firebaseUser) {
        console.log('DashPage: No Firebase user found');
        this.isLoading = false;
        return;
      }
      
      // Ensure session is initialized
      const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
      console.log('DashPage: Session initialization result:', isAuthenticated);
      
      if (!isAuthenticated) {
        console.log('DashPage: User not authenticated after session initialization');
        this.isLoading = false;
        return;
      }
      
      // Get current user ID
      this.currentUserId = await this.sessionInitService.getCurrentUserId();
      console.log('DashPage: Current user ID:', this.currentUserId);
      
      if (!this.currentUserId) {
        console.log('DashPage: No user ID available after session initialization');
        this.isLoading = false;
        return;
      }
      
      // Get user profile
      this.userProfile$ = this.userManagementService.getUserProfile(this.currentUserId);
      
      // Get user subscriptions
      this.userSubscriptions$ = this.subscriptionService.getUserSubscriptions(this.currentUserId).pipe(
        map(subscription => subscription?.services || [])
      );
      
      // Get stock recommendations from Firestore (only for users with swing-trade or travesting-exclusive)
      this.stockRecommendations$ = combineLatest([
        this.userSubscriptions$,
        this.stockRecommendationsService.getStockRecommendations()
      ]).pipe(
        map(([subscriptions, recommendations]) => {
          console.log('DashPage: Subscriptions count:', subscriptions.length);
          console.log('DashPage: Subscriptions:', subscriptions.map(s => ({ id: s.id, name: s.name, isPurchased: s.isPurchased })));
          console.log('DashPage: Recommendations received:', recommendations.length);
          
          // Check if user has swing-trade or travesting-exclusive subscription
          // Note: subscriptions array already contains only purchased services, but we check isPurchased as safety
          const hasRecommendationService = this.hasRecommendationService(subscriptions);
          console.log('DashPage: Has recommendation service (swing-trade or travesting-exclusive):', hasRecommendationService);
          console.log('DashPage: Service IDs found:', subscriptions.map(s => s.id));
          
          if (!hasRecommendationService) {
            console.log('DashPage: No swing-trade or travesting-exclusive subscription, returning empty array');
            console.log('DashPage: Available subscriptions:', subscriptions.map(s => s.id));
            return [];
          }
          
          // Filter out stocks marked for deletion
          const activeRecommendations = recommendations.filter(rec => !rec.isMarkedForDeletion);
          console.log('DashPage: Active recommendations (excluding deleted):', activeRecommendations.length);
          
          // Log recommendation IDs for debugging
          if (activeRecommendations.length > 0) {
            console.log('DashPage: Recommendation IDs:', activeRecommendations.map(r => r.id));
          }
          
          return activeRecommendations;
        }),
        switchMap(recommendations => {
          if (recommendations.length === 0) {
            console.log('DashPage: No recommendations after filtering, returning empty array');
            return of([]);
          }
          
          // Fetch live prices for all recommendations
          // const symbols = recommendations.map(rec => rec.stockSymbol);
          // return this.stockPriceService.getStockPrices(symbols).pipe(
          //   map(livePrices => {
          //     // Update recommendations with live prices
          //     return recommendations.map(rec => {
          //       const livePrice = livePrices.find(price => price.symbol === rec.stockSymbol);
          //       if (livePrice) {
          //         return {
          //           ...rec,
          //           livePrice: livePrice.price,
          //           // Recalculate returns based on live price
          //           totalReturns: rec.currentPrice ? ((livePrice.price - rec.currentPrice) / rec.currentPrice) * 100 : rec.totalReturns
          //         };
          //       }
          //       return rec;
          //     });
          //   }),
          //   catchError(error => {
          //     console.error('Error fetching live prices:', error);
          //     // Return recommendations without live prices if API fails
          //     return of(recommendations);
          //   })
          // );
          
          // Return recommendations without live price fetching
          console.log('DashPage: Final recommendations count before return:', recommendations.length);
          return of(recommendations);
        })
      );
      
      console.log('DashPage: Initialization completed successfully');
      
    } catch (error) {
      console.error('DashPage: Error during initialization:', error);
    } finally {
      this.isLoading = false;
    }
  }

  ngOnInit() {
    // Dashboard initialization is handled in constructor via initializeDashboard()
    this.isLoading = false;
  }

  ngOnDestroy() {
    // Unsubscribe from subscription changes
    if (this.subscriptionChangeSubscription) {
      this.subscriptionChangeSubscription.unsubscribe();
    }
  }


  // Stock recommendation helpers
  getActionColor(action: string): string {
    switch (action?.toUpperCase()) {
      case 'BUY': return 'success';
      case 'SELL': return 'danger';
      case 'HOLD': return 'warning';
      default: return 'medium';
    }
  }

  getActionIcon(action: string): string {
    switch (action?.toUpperCase()) {
      case 'BUY': return 'trending-up';
      case 'SELL': return 'trending-down';
      case 'HOLD': return 'pause';
      default: return 'help';
    }
  }

  getRiskColor(riskLevel: string): string {
    switch (riskLevel) {
      case 'low': return 'success';
      case 'medium': return 'warning';
      case 'high': return 'danger';
      default: return 'medium';
    }
  }

    getCategoryIcon(durationText: string): string {
    switch (durationText) {
      case '1-3': return 'calendar';
      case '1-6': return 'time';
      case '1-12': return 'trending-up';
      default: return 'help';
    }
  }

  // Time formatting
  getTimeAgo(timestamp: any): string {
    let date: Date;
    
    // Handle both Date objects and Firestore Timestamps
    if (timestamp && typeof timestamp.toDate === 'function') {
      date = timestamp.toDate();
    } else if (timestamp instanceof Date) {
      date = timestamp;
    } else {
      return 'Unknown time';
    }
    
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  }

  getFormattedDateTime(timestamp: any): string {
    if (!timestamp) return 'Unknown date';
    
    try {
      let date: Date;
      
      if (timestamp.toDate && typeof timestamp.toDate === 'function') {
        date = timestamp.toDate();
      } else if (timestamp instanceof Date) {
        date = timestamp;
      } else {
        date = new Date(timestamp);
      }
      
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error('Error formatting date time:', error);
      return 'Unknown date';
    }
  }

  getFormattedDate(timestamp: any): string {
    if (!timestamp) return 'Unknown date';
    
    try {
      let date: Date;
      
      if (timestamp.toDate && typeof timestamp.toDate === 'function') {
        date = timestamp.toDate();
      } else if (timestamp instanceof Date) {
        date = timestamp;
      } else {
        date = new Date(timestamp);
      }
      
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Unknown date';
    }
  }

  getFormattedTime(timestamp: any): string {
    if (!timestamp) return 'Unknown time';
    
    try {
      let date: Date;
      
      if (timestamp.toDate && typeof timestamp.toDate === 'function') {
        date = timestamp.toDate();
      } else if (timestamp instanceof Date) {
        date = timestamp;
      } else {
        date = new Date(timestamp);
      }
      
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch (error) {
      console.error('Error formatting time:', error);
      return 'Unknown time';
    }
  }

  formatActionDate(dateString: string): string {
    if (!dateString) return 'Unknown date';
    
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        // Try parsing as YYYY-MM-DD format
        const parts = dateString.split('-');
        if (parts.length === 3) {
          const year = parseInt(parts[0], 10);
          const month = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[2], 10);
          const parsedDate = new Date(year, month, day);
          if (!isNaN(parsedDate.getTime())) {
            return parsedDate.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            });
          }
        }
        return dateString; // Return as-is if can't parse
      }
      
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch (error) {
      console.error('Error formatting action date:', error);
      return dateString;
    }
  }

  getPotentialPercentage(rec: any): number {
    const entryPrice = rec.entryPrice || rec.currentPrice;
    if (!entryPrice || !rec.targetPrice) return 0;
    
    return ((rec.targetPrice - entryPrice) / entryPrice) * 100;
  }

  // Calculate total returns based on recommendation type
  calculateTotalReturns(rec: any): number {
    const entryPrice = rec.entryPrice || rec.currentPrice;
    const currentPrice = rec.livePrice || rec.targetPrice || rec.currentPrice;
    
    if (!entryPrice || !currentPrice) return 0;
    
    // For BUY recommendations: positive if price went up
    if (rec.recommendation === 'BUY') {
      return ((currentPrice - entryPrice) / entryPrice) * 100;
    }
    
    // For SELL recommendations: positive if price went down
    if (rec.recommendation === 'SELL') {
      return ((entryPrice - currentPrice) / entryPrice) * 100;
    }
    
    // For HOLD: just show the price difference
    return ((currentPrice - entryPrice) / entryPrice) * 100;
  }

  // Calculate days elapsed since recommendation
  getDaysElapsed(rec: any): number {
    if (!rec.createdAt) return 0;
    
    try {
      let createdDate: Date;
      
      if (rec.createdAt.toDate && typeof rec.createdAt.toDate === 'function') {
        createdDate = rec.createdAt.toDate();
      } else if (rec.createdAt instanceof Date) {
        createdDate = rec.createdAt;
      } else {
        createdDate = new Date(rec.createdAt);
      }
      
      const now = new Date();
      const diffTime = Math.abs(now.getTime() - createdDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      return diffDays;
    } catch (error) {
      console.error('Error calculating days elapsed:', error);
      return 0;
    }
  }

  // Format total returns display
  formatTotalReturns(rec: any): string {
    const returns = this.calculateTotalReturns(rec);
    const days = this.getDaysElapsed(rec);
    const sign = returns >= 0 ? '+' : '';
    
    return `${sign}${returns.toFixed(2)}% in ${days} days`;
  }

  // Get color class for returns
  getReturnsColor(rec: any): string {
    const returns = this.calculateTotalReturns(rec);
    return returns >= 0 ? 'positive' : 'negative';
  }

  isLossBooked(recommendation: StockRecommendation | any): boolean {
    if (!recommendation || recommendation.profitEarned === undefined || recommendation.profitEarned === null) {
      return false;
    }

    const profitValue = recommendation.profitEarned;

    if (typeof profitValue === 'number') {
      return profitValue < 0;
    }

    const profitString = String(profitValue).trim();
    if (!profitString) {
      return false;
    }

    const lowerCaseValue = profitString.toLowerCase();

    if (lowerCaseValue.includes('no loss')) {
      return false;
    }

    if (lowerCaseValue.includes('loss booked') || lowerCaseValue.includes('booked loss')) {
      return true;
    }

    if (/\b(loss|losses)\b/.test(lowerCaseValue)) {
      return true;
    }

    if (lowerCaseValue.includes('(') && lowerCaseValue.includes(')')) {
      return true;
    }

    const numericPortion = lowerCaseValue.replace(/[^0-9.\-]/g, '');
    if (numericPortion) {
      const parsedNumber = parseFloat(numericPortion);
      if (!isNaN(parsedNumber) && parsedNumber < 0) {
        return true;
      }
    }

    return false;
  }

  getDurationBadge(reason: string): { text: string; color: string } {
    if (!reason) return { text: 'Unknown', color: 'medium' };
    
    const lowerReason = reason.toLowerCase();
    
    // Check for short term indicators (days, weeks, 1-2 months)
    if (lowerReason.includes('day') || lowerReason.includes('week') || 
        lowerReason.includes('1 month') || lowerReason.includes('1-2 month')) {
      return { text: 'Short Term', color: 'success' };
    }
    
    // Check for mid term indicators (2-6 months, 3-6 months)
    if (lowerReason.includes('2-3 month') || lowerReason.includes('3-6 month') || 
        lowerReason.includes('2-6 month') || lowerReason.includes('4-6 month')) {
      return { text: 'Mid Term', color: 'warning' };
    }
    
    // Check for long term indicators (6+ months, 1+ year, long term)
    if (lowerReason.includes('6 month') || lowerReason.includes('1 year') || 
        lowerReason.includes('long term') || lowerReason.includes('1-3 month')) {
      return { text: 'Long Term', color: 'primary' };
    }
    
    // Default fallback
    return { text: 'Mid Term', color: 'medium' };
  }

  // Check if user has active subscriptions
  hasActiveSubscriptions(subscriptions: Service[]): boolean {
    return subscriptions.length > 0;
  }

  // Check if user has a service that provides recommendations (swing-trade or travesting-exclusive)
  hasRecommendationService(subscriptions: Service[]): boolean {
    if (!subscriptions || subscriptions.length === 0) {
      console.log('DashPage: hasRecommendationService - No subscriptions provided');
      return false;
    }
    
    const hasService = subscriptions.some(sub => {
      const isRecommendationService = sub.id === 'swing-trade' || sub.id === 'travesting-exclusive';
      const isPurchased = sub.isPurchased === true;
      console.log(`DashPage: Checking service ${sub.id}: isRecommendationService=${isRecommendationService}, isPurchased=${isPurchased}`);
      return isRecommendationService && isPurchased;
    });
    
    console.log('DashPage: hasRecommendationService result:', hasService);
    return hasService;
  }

  // Check if user only has wealth-builder (and no recommendation services)
  hasOnlyWealthBuilder(subscriptions: Service[]): boolean {
    if (subscriptions.length === 0) return false;
    const hasWealthBuilder = subscriptions.some(sub => sub.id === 'wealth-builder' && sub.isPurchased);
    const hasRecommendationService = this.hasRecommendationService(subscriptions);
    return hasWealthBuilder && !hasRecommendationService;
  }

  // Check if user has purchased any of the three main services
  hasAnyPurchasedService(subscriptions: Service[]): boolean {
    if (!subscriptions || subscriptions.length === 0) {
      console.log('DashPage: hasAnyPurchasedService - No subscriptions provided');
      return false;
    }
    
    console.log('DashPage: hasAnyPurchasedService - Checking subscriptions:', subscriptions.map(s => ({ id: s.id, isPurchased: s.isPurchased })));
    
    const hasService = subscriptions.some(sub => {
      const isMainService = sub.id === 'wealth-builder' || sub.id === 'swing-trade' || sub.id === 'travesting-exclusive';
      const isPurchased = sub.isPurchased === true;
      console.log(`DashPage: Checking ${sub.id}: isMainService=${isMainService}, isPurchased=${isPurchased}`);
      return isMainService && isPurchased;
    });
    
    console.log('DashPage: hasAnyPurchasedService result:', hasService);
    return hasService;
  }

  // Get primary subscription plan
  getPrimarySubscription(subscriptions: Service[]): Service | null {
    if (subscriptions.length === 0) return null;
    
    // Priority: Travesting Exclusive > Swing Trade > Wealth Builder
    const priorityOrder = ['travesting-exclusive', 'swing-trade', 'wealth-builder'];
    
    for (const planId of priorityOrder) {
      const subscription = subscriptions.find(s => s.id === planId);
      if (subscription) return subscription;
    }
    
    return subscriptions[0]; // Fallback to first subscription
  }

  // Get status color for profit/loss indicator
  getStatusColor(status: string, totalReturns?: number): string {
    if (status === 'target-hit' || status === 'profit-booked') return 'success';
    if (status === 'stop-loss') return 'danger';
    if (totalReturns && totalReturns > 0) return 'success';
    if (totalReturns && totalReturns < 0) return 'danger';
    return 'medium';
  }

  // Get status icon for profit/loss indicator
  getStatusIcon(status: string, totalReturns?: number): string {
    if (status === 'target-hit' || status === 'profit-booked') return 'checkmark-circle';
    if (status === 'stop-loss') return 'close-circle';
    if (totalReturns && totalReturns > 0) return 'trending-up';
    if (totalReturns && totalReturns < 0) return 'trending-down';
    return 'time';
  }

  // Get status text for profit/loss indicator
  getStatusText(status: string, totalReturns?: number): string {
    if (status === 'target-hit') return 'Target Hit';
    if (status === 'profit-booked') return 'Profit Booked';
    if (status === 'stop-loss') return 'Stop Loss Hit';
    if (status === 'expired') return 'Expired';
    if (totalReturns && totalReturns > 0) return 'In Profit';
    if (totalReturns && totalReturns < 0) return 'In Loss';
    return 'Active';
  }

  // Format returns percentage
  formatReturns(returns?: number): string {
    if (!returns) return '0%';
    const sign = returns > 0 ? '+' : '';
    return `${sign}${returns.toFixed(2)}%`;
  }

  // Show trade details popup
  async showTradeDetails(recommendation: StockRecommendation) {
    const alert = await this.alertController.create({
      header: `${recommendation.stockName} (${recommendation.stockSymbol})`,
      subHeader: 'Trade Details',
      message: recommendation.tradeDetails || 'No additional trade details available.',
      buttons: [
        {
          text: 'Close',
          role: 'cancel'
        }
      ]
    });

    await alert.present();
  }

  // Open research report
  openResearchReport(recommendation: StockRecommendation) {
    if (recommendation.researchReportUrl) {
      window.open(recommendation.researchReportUrl, '_blank');
    }
  }
}
