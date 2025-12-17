import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { SubscriptionService, Service } from '../services/subscription.service';
import { UserSessionService } from '../services/user-session.service';
import { UserManagementService } from '../services/user-management.service';
import { StockRecommendationsService, StockRecommendation } from '../services/stock-recommendations.service';
import { KYCService } from '../services/kyc.service';
import { Observable, of, firstValueFrom, Subscription } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

export interface SwingTradeRecommendation {
  id: string;
  stockName: string;
  stockSymbol: string;
  action: 'buy' | 'sell' | 'hold';
  currentPrice: number;
  targetPrice: number;
  stopLoss: number;
  recommendation: string;
  riskLevel: 'low' | 'medium' | 'high';
  timestamp: Date;
  expiryDate: Date;
  adminName: string;
  category: 'swing' | 'intraday' | 'long-term';
  swingDuration: string;
  technicalSetup: string;
  marketSentiment: 'bullish' | 'bearish' | 'neutral';
}

@Component({
  selector: 'app-swing-trade',
  templateUrl: './swing-trade.page.html',
  styleUrls: ['./swing-trade.page.scss'],
  standalone: false,
})
export class SwingTradePage implements OnInit, OnDestroy {
  userSubscriptions$: Observable<Service[]> = of([]);
  swingTradeRecommendations$: Observable<StockRecommendation[]> = of([]);
  filteredRecommendations$: Observable<StockRecommendation[]> = of([]);
  
  currentUserId: string | null = null;
  isLoading = true;
  hasAccess = false;
  selectedFilter: string = 'all';

  // Statistics properties
  activeRecommendationsCount: number = 0;
  buyRecommendationsCount: number = 0;
  averageSwingDuration: string = '0d';

  // Filter options
  filters = [
    { label: 'All', value: 'all', icon: 'grid-outline' },
    { label: 'Buy', value: 'buy', icon: 'trending-up' },
    { label: 'Sell', value: 'sell', icon: 'trending-down' },
    { label: 'Hold', value: 'hold', icon: 'pause' },
    { label: 'High Risk', value: 'high', icon: 'alert-circle' },
    { label: 'Low Risk', value: 'low', icon: 'shield-checkmark' }
  ];

  // Stock recommendations are now fetched from Firestore in real-time

  isKYCVerified = false;
  showKYCMessage = false;
  private kycSubscription: Subscription | null = null;

  constructor(
    private subscriptionService: SubscriptionService,
    private userSessionService: UserSessionService,
    private stockRecommendationsService: StockRecommendationsService,
    private userManagementService: UserManagementService,
    private router: Router,
    private kycService: KYCService
  ) {
    this.subscriptionService.subscriptionChanges$.subscribe(updated => {
      if (updated && this.currentUserId && this.isKYCVerified) {
        this.initializeSwingTrade();
      }
    });
  }

  async ngOnInit() {
    this.isLoading = true;
    
    const currentUserId = this.userSessionService.currentUserId;
    
    // Initialize KYC service for current user
    if (currentUserId) {
      this.kycService.initializeForUser(currentUserId);
    }

    // Subscribe to KYC status changes
    this.kycSubscription = this.kycService.kycStatus$.subscribe(status => {
      if (status) {
        this.isKYCVerified = status.isVerified;
        this.showKYCMessage = !this.isKYCVerified;
        
        // If KYC is verified and not initialized, initialize swing trade
        if (this.isKYCVerified && !this.hasAccess && !this.isLoading) {
          this.initializeSwingTrade();
        }
        
        console.log('SwingTradePage: KYC status updated from service:', status);
      } else {
        this.isKYCVerified = false;
        this.showKYCMessage = true;
      }
    });
    
    await this.checkKYCVerification();

    if (this.isKYCVerified) {
      this.initializeSwingTrade();
    } else {
      this.showKYCMessage = true;
      this.isLoading = false;
    }
  }

  ngOnDestroy() {
    if (this.kycSubscription) {
      this.kycSubscription.unsubscribe();
    }
  }

  private async checkKYCVerification() {
    try {
      const currentUserId = this.userSessionService.currentUserId;
      if (!currentUserId) {
        this.showKYCMessage = true;
        return;
      }

      // Use KYC service to get status
      const status = await firstValueFrom(this.kycService.getKYCStatus());
      this.isKYCVerified = status?.isVerified || false;
      this.showKYCMessage = !this.isKYCVerified;
    } catch (error) {
      console.error('Error checking KYC verification:', error);
      this.isKYCVerified = false;
      this.showKYCMessage = true;
    }
  }

  navigateToKYC() {
    window.location.href = '/services';
  }

  private async initializeSwingTrade() {
    try {
      this.isLoading = true;
      console.log('SwingTradePage: Starting initialization...');
      
      // Get current user ID
      this.currentUserId = this.userSessionService.currentUserId;
      console.log('SwingTradePage: Current user ID:', this.currentUserId);
      
      if (!this.currentUserId) {
        console.log('SwingTradePage: No user ID available');
        this.isLoading = false;
        this.hasAccess = false;
        return;
      }
      
      // Get user subscriptions
      this.userSubscriptions$ = this.subscriptionService.getUserSubscriptions(this.currentUserId).pipe(
        map(subscription => subscription?.services || [])
      );
      
      // Check if user has swing trade subscription
      this.userSubscriptions$.subscribe(subscriptions => {
        const hasSwingTradeSubscription = subscriptions.some(sub => 
          (sub.id === 'swing-trade' || sub.id === 'travesting-exclusive') && sub.isPurchased
        );
        
        this.hasAccess = hasSwingTradeSubscription;
        console.log('SwingTradePage: Has swing trade access:', this.hasAccess);
        
        // Load swing trade recommendations regardless of access (for display purposes)
        this.loadSwingTradeRecommendations();
        
        // Set loading to false after checking access
        this.isLoading = false;
      });
      
      console.log('SwingTradePage: Initialization completed successfully');
      
    } catch (error) {
      console.error('SwingTradePage: Error during initialization:', error);
      this.isLoading = false;
      this.hasAccess = false;
    }
  }

  private loadSwingTradeRecommendations() {
    // Get swing trade recommendations from Firestore (only for subscribed users)
    this.swingTradeRecommendations$ = this.userSubscriptions$.pipe(
      switchMap(subscriptions => {
        const hasAccess = subscriptions.some(sub => 
          (sub.id === 'swing-trade' || sub.id === 'travesting-exclusive') && sub.isPurchased
        );
        
        console.log('SwingTradePage: Subscriptions:', subscriptions);
        console.log('SwingTradePage: Has access:', hasAccess);
        
        // For debugging, show recommendations even without subscription
        // TODO: Remove this after debugging
        if (!hasAccess) {
          console.log('SwingTradePage: No subscription access, but showing recommendations for debugging');
        }
        
        // Get all recommendations for swing trading (show all types, excluding deleted)
        return this.stockRecommendationsService.getStockRecommendations().pipe(
          map(recommendations => {
            // Filter out stocks marked for deletion
            const activeRecommendations = recommendations.filter(rec => !rec.isMarkedForDeletion);
            console.log('SwingTradePage: Active recommendations (excluding deleted):', activeRecommendations.length);
            console.log('SwingTradePage: Showing all recommendations for swing trading');
            return activeRecommendations;
          })
        );
      })
    );
    
    // Initialize filtered recommendations
    this.filteredRecommendations$ = this.swingTradeRecommendations$;
    
    // Calculate statistics
    this.swingTradeRecommendations$.subscribe(recs => {
      this.activeRecommendationsCount = recs.length;
      this.buyRecommendationsCount = recs.filter(r => r.recommendation === 'BUY').length;
      
      if (recs.length === 0) {
        this.averageSwingDuration = '0d';
      } else {
        // Calculate average based on returns days or default to 7 days
        const totalDays = recs.reduce((sum, rec) => {
          return sum + (rec.returnsDays || 7);
        }, 0);
        const avg = Math.round(totalDays / recs.length);
        this.averageSwingDuration = avg > 0 ? `${avg}d` : '7d';
      }
    });
  }

  // Filter recommendations
  filterRecommendations(filter: string) {
    this.selectedFilter = filter;
    
    this.filteredRecommendations$ = this.swingTradeRecommendations$.pipe(
      map(recommendations => {
        if (filter === 'all') {
          return recommendations;
        } else if (filter === 'buy' || filter === 'sell' || filter === 'hold') {
          return recommendations.filter(rec => rec.recommendation === filter.toUpperCase());
        } else if (filter === 'high' || filter === 'low' || filter === 'medium') {
          return recommendations.filter(rec => rec.riskLevel === filter);
        }
        return recommendations;
      })
    );
  }

  // Refresh recommendations
  refreshRecommendations() {
    this.isLoading = true;
    setTimeout(() => {
      this.loadSwingTradeRecommendations();
      this.isLoading = false;
    }, 500);
  }

  // Get potential return percentage
  getPotentialReturn(rec: StockRecommendation): number {
    return ((rec.targetPrice - rec.currentPrice) / rec.currentPrice) * 100;
  }

  // Get risk level as number
  getRiskLevel(riskLevel: string): number {
    switch (riskLevel) {
      case 'low': return 1;
      case 'medium': return 2;
      case 'high': return 3;
      default: return 0;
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

  getSentimentColor(sentiment: string): string {
    switch (sentiment) {
      case 'bullish': return 'success';
      case 'bearish': return 'danger';
      case 'neutral': return 'warning';
      default: return 'medium';
    }
  }

  getSentimentIcon(sentiment: string): string {
    switch (sentiment) {
      case 'bullish': return 'trending-up';
      case 'bearish': return 'trending-down';
      case 'neutral': return 'remove';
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

  getPotentialPercentage(rec: any): number {
    const entryPrice = rec.entryPrice || rec.currentPrice;
    if (!entryPrice || !rec.targetPrice) return 0;
    
    return ((rec.targetPrice - entryPrice) / entryPrice) * 100;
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
    return subscriptions.some(sub => 
      (sub.id === 'swing-trade' || sub.id === 'travesting-exclusive') && sub.isPurchased
    );
  }

  // Navigate to services page
  goToServices() {
    this.router.navigate(['/services']);
  }

  // Track by function for stock symbols
  trackByStockSymbol(index: number, stock: any): string {
    return stock.stockSymbol || index.toString();
  }

  // Get category icon
  getCategoryIcon(category: string): string {
    switch (category?.toLowerCase()) {
      case 'technology': return 'laptop';
      case 'banking': return 'card';
      case 'healthcare': return 'medical';
      case 'energy': return 'flash';
      case 'finance': return 'trending-up';
      default: return 'business';
    }
  }

  isLossBooked(stock: any): boolean {
    if (!stock || stock.profitEarned === undefined || stock.profitEarned === null) {
      return false;
    }

    const profitValue = stock.profitEarned;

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

  // Show trade details
  showTradeDetails(stock: any) {
    // Implementation for showing trade details
    console.log('Showing trade details for:', stock);
    // You can add modal or navigation logic here
  }

  // Open research report
  openResearchReport(stock: any) {
    if (stock.researchReportUrl) {
      window.open(stock.researchReportUrl, '_blank');
    }
  }
}
