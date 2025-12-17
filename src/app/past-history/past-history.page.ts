import { Component, OnInit, OnDestroy } from '@angular/core';
import { FirebaseAuthService } from '../services/firebase-auth.service';
import { UserManagementService, UserProfile } from '../services/user-management.service';
import { SubscriptionService, Service } from '../services/subscription.service';
import { UserSessionService } from '../services/user-session.service';
import { SessionInitializationService } from '../services/session-initialization.service';
import { StockRecommendationsService, StockRecommendation } from '../services/stock-recommendations.service';
import { Observable, combineLatest, of, BehaviorSubject } from 'rxjs';
import { map } from 'rxjs/operators';
import { AlertController } from '@ionic/angular';

type PastHistoryRecommendation = StockRecommendation & {
  exitDate?: any;
  exitTime?: any;
  exitPrice?: number | string;
  exitTimestamp?: any;
  isMarkedForDeletion?: boolean;
};

@Component({
  selector: 'app-past-history',
  templateUrl: './past-history.page.html',
  styleUrls: ['./past-history.page.scss'],
  standalone: false
})
export class PastHistoryPage implements OnInit, OnDestroy {
  userProfile$: Observable<UserProfile | null> = of(null);
  userSubscriptions$: Observable<Service[]> = of([]);
  pastRecommendations$: Observable<PastHistoryRecommendation[]> = of([]);
  filteredRecommendations$: Observable<PastHistoryRecommendation[]> = of([]);
  monthOptions$: Observable<Array<{ label: string; value: string }>> = of([{ label: 'All Months', value: 'all' }]);
  
  currentUserId: string | null = null;
  isLoading = true;

  searchTerm = '';
  sortOption: 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' = 'date-desc';
  selectedMonth: string = 'all';

  private sortOptionSubject = new BehaviorSubject<'date-desc' | 'date-asc' | 'name-asc' | 'name-desc'>(this.sortOption);
  private searchTermSubject = new BehaviorSubject<string>('');
  private monthFilterSubject = new BehaviorSubject<string>('all');

  constructor(
    private authService: FirebaseAuthService,
    private userManagementService: UserManagementService,
    private subscriptionService: SubscriptionService,
    private userSessionService: UserSessionService,
    private sessionInitService: SessionInitializationService,
    private stockRecommendationsService: StockRecommendationsService,
    private alertController: AlertController
  ) {
    this.initializePage();
  }

  private async initializePage() {
    try {
      console.log('PastHistoryPage: Starting initialization...');
      
      // Check Firebase auth state
      const firebaseUser = this.authService.getCurrentUser();
      console.log('PastHistoryPage: Firebase user check:', firebaseUser?.uid);
      
      if (!firebaseUser) {
        console.log('PastHistoryPage: No Firebase user found');
        this.isLoading = false;
        return;
      }
      
      // Ensure session is initialized
      const isAuthenticated = await this.sessionInitService.ensureSessionInitialized();
      console.log('PastHistoryPage: Session initialization result:', isAuthenticated);
      
      if (!isAuthenticated) {
        console.log('PastHistoryPage: User not authenticated after session initialization');
        this.isLoading = false;
        return;
      }
      
      // Get current user ID
      this.currentUserId = await this.sessionInitService.getCurrentUserId();
      console.log('PastHistoryPage: Current user ID:', this.currentUserId);
      
      if (!this.currentUserId) {
        console.log('PastHistoryPage: No user ID available after session initialization');
        this.isLoading = false;
        return;
      }
      
      // Get user profile
      this.userProfile$ = this.userManagementService.getUserProfile(this.currentUserId);
      
      // Get user subscriptions
      this.userSubscriptions$ = this.subscriptionService.getUserSubscriptions(this.currentUserId).pipe(
        map(subscription => subscription?.services || [])
      );
      
      // Get past stock recommendations (older than today)
      this.pastRecommendations$ = this.stockRecommendationsService.getPastStockRecommendations().pipe(
        map(recommendations => {
          return recommendations as PastHistoryRecommendation[];
        })
      );

      this.filteredRecommendations$ = combineLatest([
        this.pastRecommendations$,
        this.sortOptionSubject.asObservable(),
        this.searchTermSubject.asObservable(),
        this.monthFilterSubject.asObservable()
      ]).pipe(
        map(([recommendations, sortOption, searchTerm, monthFilter]) => {
          let filtered = [...recommendations];

          if (searchTerm) {
            const term = searchTerm.toLowerCase();
            filtered = filtered.filter(rec =>
              rec.stockName?.toLowerCase().includes(term) ||
              rec.stockSymbol?.toLowerCase().includes(term)
            );
          }

          if (monthFilter && monthFilter !== 'all') {
            filtered = filtered.filter(rec => {
              const date = this.getRecommendationDate(rec);
              if (!date) {
                return false;
              }
              return this.formatMonthKey(date) === monthFilter;
            });
          }

          const getDate = (rec: PastHistoryRecommendation): number => {
            const date = this.getRecommendationDate(rec);
            return date ? date.getTime() : 0;
          };

          switch (sortOption) {
            case 'name-asc':
              filtered.sort((a, b) => (a.stockName || '').localeCompare(b.stockName || ''));
              break;
            case 'name-desc':
              filtered.sort((a, b) => (b.stockName || '').localeCompare(a.stockName || ''));
              break;
            case 'date-asc':
              filtered.sort((a, b) => getDate(a) - getDate(b));
              break;
            case 'date-desc':
            default:
              filtered.sort((a, b) => getDate(b) - getDate(a));
              break;
          }

          return filtered;
        })
      );

      this.monthOptions$ = this.pastRecommendations$.pipe(
        map(recommendations => {
          const monthMap = new Map<string, string>();

          recommendations.forEach(rec => {
            const date = this.getRecommendationDate(rec);
            if (!date) {
              return;
            }
            const key = this.formatMonthKey(date);
            if (!monthMap.has(key)) {
              const label = date.toLocaleDateString('en-US', {
                month: 'long',
                year: 'numeric'
              });
              monthMap.set(key, label);
            }
          });

          const monthOptions = Array.from(monthMap.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([value, label]) => ({ value, label }));

          return [{ label: 'All Months', value: 'all' }, ...monthOptions];
        })
      );
      
      console.log('PastHistoryPage: Initialization completed successfully');
      
    } catch (error) {
      console.error('PastHistoryPage: Error during initialization:', error);
    } finally {
      this.isLoading = false;
    }
  }

  ngOnInit() {
    // Page initialization is handled in constructor via initializePage()
    this.isLoading = false;
  }

  ngOnDestroy() {
    // Cleanup if needed
  }

  onSearchChange(): void {
    this.searchTermSubject.next(this.searchTerm.trim().toLowerCase());
  }

  onSortChange(option: 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc'): void {
    this.sortOption = option;
    this.sortOptionSubject.next(option);
  }

  onSortChangeHandle(value: any): void {
    const option = this.mapSortOption(value);
    this.onSortChange(option);
  }

  private mapSortOption(value: any): 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' {
    switch (value) {
      case 'date-asc':
      case 'date-desc':
      case 'name-asc':
      case 'name-desc':
        return value;
      default:
        return 'date-desc';
    }
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.onSearchChange();
  }

  onMonthChange(value: string | null | undefined): void {
    const monthValue = value || 'all';
    this.selectedMonth = monthValue;
    this.monthFilterSubject.next(monthValue);
  }

  clearMonthFilter(): void {
    this.onMonthChange('all');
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

  private getRecommendationDate(rec: PastHistoryRecommendation): Date | null {
    const value = rec?.createdAt as any;
    if (!value) {
      return null;
    }

    if (value instanceof Date) {
      return isNaN(value.getTime()) ? null : value;
    }

    if (typeof value === 'object' && typeof value.toDate === 'function') {
      const timestampDate = value.toDate();
      return timestampDate instanceof Date && !isNaN(timestampDate.getTime()) ? timestampDate : null;
    }

    const parsed = new Date(value);
    return parsed instanceof Date && !isNaN(parsed.getTime()) ? parsed : null;
  }

  private formatMonthKey(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${year}-${month}`;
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

  getCategoryIcon(category: string): string {
    switch (category) {
      case 'swing': return 'calendar';
      case 'intraday': return 'time';
      case 'long-term': return 'trending-up';
      default: return 'help';
    }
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

  formatExitDate(recommendation: PastHistoryRecommendation): string {
    const exitValue = recommendation.exitDate ?? recommendation.exitTimestamp ?? null;
    if (!exitValue) {
      return 'N/A';
    }
    
    try {
      // Handle Timestamp objects
      if (exitValue && typeof exitValue === 'object' && typeof exitValue.toDate === 'function') {
        const date = exitValue.toDate();
        if (date instanceof Date && !isNaN(date.getTime())) {
          return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          });
        }
      }
      
      // Handle Date objects
      if (exitValue instanceof Date) {
        if (!isNaN(exitValue.getTime())) {
          return exitValue.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          });
        }
      }
      
      // Try to parse as date string
      const date = new Date(exitValue);
      if (!isNaN(date.getTime())) {
        return date.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });
      }
    } catch (error) {
      console.error('Error formatting exit date:', error, exitValue);
    }
    
    return 'N/A';
  }

  formatExitTime(recommendation: PastHistoryRecommendation): string {
    // exitTime is a string (e.g., "09:25 am"), so return it directly if it exists
    if (recommendation.exitTime && typeof recommendation.exitTime === 'string') {
      return recommendation.exitTime;
    }
    
    // If exitTime is not available, try to extract time from exitTimestamp
    const exitValue = recommendation.exitTimestamp ?? null;
    if (!exitValue) {
      return 'N/A';
    }
    
    try {
      let date: Date;
      
      // Handle Timestamp objects
      if (exitValue && typeof exitValue === 'object' && typeof exitValue.toDate === 'function') {
        date = exitValue.toDate();
      } else if (exitValue instanceof Date) {
        date = exitValue;
      } else {
        date = new Date(exitValue);
      }
      
      if (date instanceof Date && !isNaN(date.getTime())) {
        return date.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        });
      }
    } catch (error) {
      console.error('Error formatting exit time:', error, exitValue);
    }
    
    return 'N/A';
  }

  formatExitPrice(recommendation: PastHistoryRecommendation): string {
    const price = recommendation.exitPrice;
    if (price === null || price === undefined || price === '') {
      return 'N/A';
    }

    const numericValue = typeof price === 'string'
      ? parseFloat(price.replace(/,/g, ''))
      : price;

    if (typeof numericValue === 'number' && !isNaN(numericValue)) {
      return `₹${numericValue.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;
    }

    return price.toString();
  }

  hasExitDetails(recommendation: PastHistoryRecommendation): boolean {
    return Boolean(
      recommendation.exitDate ||
      recommendation.exitTime ||
      recommendation.exitTimestamp ||
      recommendation.exitPrice
    );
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

  // Check if user has active subscriptions
  hasActiveSubscriptions(subscriptions: Service[]): boolean {
    return subscriptions.length > 0;
  }

  // Show trade details popup
  async showTradeDetails(recommendation: PastHistoryRecommendation) {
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
  openResearchReport(recommendation: PastHistoryRecommendation) {
    if (recommendation.researchReportUrl) {
      window.open(recommendation.researchReportUrl, '_blank');
    }
  }
}
