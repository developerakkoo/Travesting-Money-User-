import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { Router } from '@angular/router';
import { SubscriptionService, Service } from '../services/subscription.service';
import { UserSessionService } from '../services/user-session.service';
import { FirebaseFirestoreService } from '../services/firebase-firestore.service';
import { StockPriceService, StockPrice } from '../services/stock-price.service';
import { StockRecommendationsService, StockRecommendation as FirestoreStockRecommendation } from '../services/stock-recommendations.service';
import { KYCService } from '../services/kyc.service';
import { Observable, of, combineLatest, Subscription, firstValueFrom } from 'rxjs';
import { map, switchMap, catchError } from 'rxjs/operators';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Capacitor } from '@capacitor/core';

export interface ExclusiveContent {
  id: string;
  title: string;
  type: 'live-session' | 'premium-report' | 'exclusive-analysis' | 'market-insight';
  description: string;
  content: string;
  timestamp: Date;
  adminName: string;
  priority: 'high' | 'medium' | 'low';
  category: string;
  tags: string[];
}

export interface LiveSession {
  id: string;
  title: string;
  description: string;
  scheduledTime: Date;
  duration: string;
  adminName: string;
  status: 'upcoming' | 'live' | 'completed';
  participants: number;
  meetingLink?: string;
}

interface Holding {
  id?: string;
  createdAt: any;
  createdBy: string;
  instrument: string;
  name: string;
  percentageOfHoldings: number;
  sector: string;
  marketCapitalization?: string;
  [key: string]: any;
}

interface StockRecommendation extends StockPrice {
  recommendation: 'BUY' | 'SELL' | 'HOLD';
  targetPrice: number;
  upsidePotential: number;
  riskLevel: number;
  analystRating: string;
  sector: string;
}

interface RecommendationFilter {
  label: string;
  value: string;
  icon: string;
}

interface MutualFund {
  id?: string;
  fundName: string;
  category: string;
  portfolioWeight: number;
  expenseRatio: number;
  role: string;
  createdAt: string;
  createdBy: string;
}

@Component({
  selector: 'app-travesting-exclusive',
  templateUrl: './travesting-exclusive.page.html',
  styleUrls: ['./travesting-exclusive.page.scss'],
  standalone: false,
})
export class TravestingExclusivePage implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('sectorChart', { static: false }) sectorChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('marketCapChart', { static: false }) marketCapChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('allocationChart', { static: false }) allocationChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('mutualFundChart', { static: false }) mutualFundChartRef!: ElementRef<HTMLCanvasElement>;

  userSubscriptions$: Observable<Service[]> = of([]);
  exclusiveContent$: Observable<ExclusiveContent[]> = of([]);
  liveSessions$: Observable<LiveSession[]> = of([]);
  
  currentUserId: string | null = null;
  isLoading = true;
  hasAccess = false;
  selectedTab: 'content' | 'recommendations' | 'portfolio' | 'mutual-funds' = 'recommendations';
  
  // KYC Verification properties
  isKYCVerified = false;
  showKYCMessage = false;
  private kycSubscription: Subscription | null = null;

  // Statistics properties
  totalContentCount: number = 0;
  upcomingSessionsCount: number = 0;
  highPriorityCount: number = 0;

  // Portfolio properties
  holdings: Holding[] = [];
  filteredHoldings: Holding[] = [];
  isLoadingPortfolio = false;
  portfolioError: string | null = null;
  searchTerm = '';
  currentPage = 1;
  itemsPerPage = 10;
  private sectorChart: Chart | null = null;
  private marketCapchart: Chart | null = null;
  private allocationChart: Chart | null = null;
  private mutualFundChart: Chart | null = null;

  // Mutual Funds properties
  mutualFunds: MutualFund[] = [];
  filteredMutualFunds: MutualFund[] = [];
  isLoadingMutualFunds = false;
  mutualFundsError: string | null = null;
  mutualFundsSearchTerm = '';
  mutualFundsCurrentPage = 1;

  // PDF Viewer properties
  showMutualFundsPdfViewer = false;
  mutualFundsPdfSource: SafeResourceUrl;
  showMobilePdfRestriction = false;

  // Stock Recommendations properties
  stockRecommendations$: Observable<FirestoreStockRecommendation[]> = of([]);
  filteredRecommendations$: Observable<FirestoreStockRecommendation[]> = of([]);
  isLoadingRecommendations = false;
  selectedFilter = 'all';

  recommendationFilters: RecommendationFilter[] = [
    { label: 'All', value: 'all', icon: 'grid-outline' },
    { label: 'Buy', value: 'buy', icon: 'trending-up' },
    { label: 'Sell', value: 'sell', icon: 'trending-down' },
    { label: 'Technology', value: 'technology', icon: 'laptop' },
    { label: 'Banking', value: 'banking', icon: 'card' },
    { label: 'Healthcare', value: 'healthcare', icon: 'medical' }
  ];

  // Mock data for demonstration - in real app, this would come from Firestore
  private mockExclusiveContent: ExclusiveContent[] = [
    {
      id: '1',
      title: 'Weekly Market Outlook - Premium Analysis',
      type: 'premium-report',
      description: 'Comprehensive analysis of market trends, sector rotation, and investment opportunities for the coming week.',
      content: 'Based on technical and fundamental analysis, we expect continued bullish momentum in IT and banking sectors. Key levels to watch: Nifty support at 19,500 and resistance at 19,800.',
      timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
      adminName: 'Omkar Kadam',
      priority: 'high',
      category: 'Market Analysis',
      tags: ['Nifty', 'Sector Analysis', 'Technical Analysis']
    },
    {
      id: '2',
      title: 'Exclusive Stock Pick - Undervalued Gems',
      type: 'exclusive-analysis',
      description: 'Deep dive into 3 undervalued stocks with strong fundamentals and growth potential.',
      content: 'Our research team has identified 3 stocks trading below their intrinsic value with strong fundamentals and growth catalysts. These include a mid-cap IT company and two small-cap manufacturing stocks.',
      timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000), // 6 hours ago
      adminName: 'Omkar Kadam',
      priority: 'high',
      category: 'Stock Picks',
      tags: ['Undervalued', 'Growth Stocks', 'Fundamental Analysis']
    },
    {
      id: '3',
      title: 'Market Sentiment Analysis - Fear & Greed Index',
      type: 'market-insight',
      description: 'Analysis of current market sentiment and its implications for trading strategies.',
      content: 'The current Fear & Greed Index shows moderate greed levels, suggesting cautious optimism. This environment favors quality stocks and defensive sectors.',
      timestamp: new Date(Date.now() - 12 * 60 * 60 * 1000), // 12 hours ago
      adminName: 'Omkar Kadam',
      priority: 'medium',
      category: 'Market Sentiment',
      tags: ['Sentiment', 'Psychology', 'Market Timing']
    }
  ];

  private mockLiveSessions: LiveSession[] = [
    {
      id: '1',
      title: 'Weekly Market Review & Outlook',
      description: 'Join us for a comprehensive review of the week\'s market performance and our outlook for the coming week.',
      scheduledTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days from now
      duration: '60 minutes',
      adminName: 'Omkar Kadam',
      status: 'upcoming',
      participants: 45,
      meetingLink: 'https://meet.google.com/abc-defg-hij'
    },
    {
      id: '2',
      title: 'Live Trading Session - Nifty Options',
      description: 'Watch live options trading strategies and learn risk management techniques.',
      scheduledTime: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000), // 1 day from now
      duration: '90 minutes',
      adminName: 'Omkar Kadam',
      status: 'upcoming',
      participants: 32,
      meetingLink: 'https://meet.google.com/xyz-1234-mno'
    },
    {
      id: '3',
      title: 'Portfolio Review Session',
      description: 'Get your portfolio reviewed by our experts and receive personalized recommendations.',
      scheduledTime: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago (completed)
      duration: '45 minutes',
      adminName: 'Omkar Kadam',
      status: 'completed',
      participants: 28
    }
  ];

  constructor(
    private subscriptionService: SubscriptionService,
    private userSessionService: UserSessionService,
    private firestoreService: FirebaseFirestoreService,
    private stockPriceService: StockPriceService,
    private stockRecommendationsService: StockRecommendationsService,
    private kycService: KYCService,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {
    Chart.register(...registerables);
    this.initializeTravestingExclusive();
    
    // Initialize PDF source for mutual funds
    const mutualFundsPdfUrl = 'assets/Mutual Fund Portfolio.pdf#toolbar=1&navpanes=0&scrollbar=1&view=FitH&zoom=page-width';
    this.mutualFundsPdfSource = this.sanitizer.bypassSecurityTrustResourceUrl(mutualFundsPdfUrl);
    
    // Subscribe to subscription changes for real-time updates
    this.subscriptionService.subscriptionChanges$.subscribe(updated => {
      if (updated && this.currentUserId) {
        console.log('TravestingExclusivePage: Subscription changed, reinitializing...');
        this.initializeTravestingExclusive();
      }
    });
  }

  ngAfterViewInit() {
    // Charts will be created when portfolio tab is selected
    // No need to create them here since default tab is 'recommendations'
  }

  private async initializeTravestingExclusive() {
    try {
      console.log('TravestingExclusivePage: Starting initialization...');
      
      // Get current user ID
      this.currentUserId = this.userSessionService.currentUserId;
      console.log('TravestingExclusivePage: Current user ID:', this.currentUserId);
      
      if (!this.currentUserId) {
        console.log('TravestingExclusivePage: No user ID available');
        this.isLoading = false;
        this.hasAccess = false;
        this.showKYCMessage = true;
        return;
      }
      
      // Initialize KYC service for current user
      this.kycService.initializeForUser(this.currentUserId);
      
      // Subscribe to KYC status changes
      this.kycSubscription = this.kycService.kycStatus$.subscribe(status => {
        if (status) {
          this.isKYCVerified = status.isVerified;
          this.showKYCMessage = !this.isKYCVerified;
          
          // If KYC is verified and content hasn't been loaded, load it
          if (this.isKYCVerified && this.hasAccess) {
            this.loadExclusiveContent();
          }
          
          console.log('TravestingExclusivePage: KYC status updated from service:', status);
        } else {
          this.isKYCVerified = false;
          this.showKYCMessage = true;
        }
      });
      
      // Check KYC verification status initially
      await this.checkKYCVerification();
      
      // Get user subscriptions
      this.userSubscriptions$ = this.subscriptionService.getUserSubscriptions(this.currentUserId).pipe(
        map(subscription => subscription?.services || [])
      );
      
      // Check if user has Travesting Exclusive subscription
      this.userSubscriptions$.subscribe(subscriptions => {
        const hasExclusiveSubscription = subscriptions.some(sub => 
          sub.id === 'travesting-exclusive' && sub.isPurchased
        );
        
        this.hasAccess = hasExclusiveSubscription;
        console.log('TravestingExclusivePage: Has exclusive access:', this.hasAccess);
        
        // Only load exclusive content if KYC is verified and has access
        if (this.isKYCVerified && this.hasAccess) {
          this.loadExclusiveContent();
        }
        
        // Set loading to false after checking access
        this.isLoading = false;
      });
      
      console.log('TravestingExclusivePage: Initialization completed successfully');
      
    } catch (error) {
      console.error('TravestingExclusivePage: Error during initialization:', error);
      this.isLoading = false;
      this.hasAccess = false;
      this.showKYCMessage = true;
    }
  }

  private loadExclusiveContent() {
    // Only load content if KYC is verified
    if (!this.isKYCVerified) {
      console.log('TravestingExclusivePage: KYC not verified, skipping content load');
      return;
    }
    
    // Get exclusive content (only for subscribed users)
    this.exclusiveContent$ = this.userSubscriptions$.pipe(
      map(subscriptions => {
        const hasAccess = subscriptions.some(sub => 
          sub.id === 'travesting-exclusive' && sub.isPurchased
        );
        
        if (!hasAccess) return [];
        
        return this.mockExclusiveContent;
      })
    );

    // Get live sessions (only for subscribed users)
    this.liveSessions$ = this.userSubscriptions$.pipe(
      map(subscriptions => {
        const hasAccess = subscriptions.some(sub => 
          sub.id === 'travesting-exclusive' && sub.isPurchased
        );
        
        if (!hasAccess) return [];
        
        return this.mockLiveSessions;
      })
    );

    // Calculate statistics
    this.exclusiveContent$.subscribe(content => {
      this.totalContentCount = content.length;
      this.highPriorityCount = content.filter(c => c.priority === 'high').length;
    });

    this.liveSessions$.subscribe(sessions => {
      this.upcomingSessionsCount = sessions.filter(s => s.status === 'upcoming').length;
    });

    // Load portfolio and stock recommendations
    this.loadPortfolio();
    this.loadStockRecommendations();
  }

  // Refresh content
  refreshContent() {
    this.isLoading = true;
    setTimeout(() => {
      this.loadExclusiveContent();
      this.isLoading = false;
    }, 500);
  }

  ngOnInit() {
    // Initialization is handled in constructor via initializeTravestingExclusive()
    // Load mutual funds when component initializes
    this.loadMutualFunds();
  }

  ngOnDestroy() {
    // Cleanup charts
    if (this.mutualFundChart) {
      this.mutualFundChart.destroy();
      this.mutualFundChart = null;
    }
    
    // Unsubscribe from KYC status changes
    if (this.kycSubscription) {
      this.kycSubscription.unsubscribe();
      this.kycSubscription = null;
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
      console.error('TravestingExclusivePage: Error checking KYC verification:', error);
      this.showKYCMessage = true;
    }
  }

  navigateToKYC() {
    // Navigate to services page for KYC verification
    this.router.navigate(['/services']);
  }

  // Tab management
  setTab(event: any) {
    const tab = event.detail.value as 'content' | 'recommendations' | 'portfolio' | 'mutual-funds';
    if (!tab) {
      return;
    }
    
    console.log('TravestingExclusivePage: setTab() called with tab:', tab);
    this.selectedTab = tab;
    
    // Create chart when switching to mutual funds tab
    if (tab === 'mutual-funds') {
      if (this.mutualFunds.length === 0) {
        this.loadMutualFunds();
      } else {
        // If data already loaded, recreate chart after view updates
        // Use multiple attempts to ensure ViewChild is available
        let attempts = 0;
        const maxAttempts = 10;
        const tryCreateChart = () => {
          attempts++;
          if (this.mutualFundChartRef?.nativeElement) {
            this.createMutualFundChart();
          } else if (attempts < maxAttempts) {
            setTimeout(tryCreateChart, 100);
          }
        };
        setTimeout(tryCreateChart, 200);
      }
    } else if (tab === 'portfolio') {
      // Recreate portfolio charts when switching back to portfolio tab
      if (this.holdings.length > 0) {
        setTimeout(() => {
          this.generateCharts();
        }, 200);
      } else {
        this.loadPortfolio();
      }
    }
  }

  // Content helpers
  getContentTypeIcon(type: string): string {
    switch (type) {
      case 'live-session': return 'videocam';
      case 'premium-report': return 'document-text';
      case 'exclusive-analysis': return 'analytics';
      case 'market-insight': return 'bulb';
      default: return 'help';
    }
  }

  getContentTypeColor(type: string): string {
    switch (type) {
      case 'live-session': return 'danger';
      case 'premium-report': return 'primary';
      case 'exclusive-analysis': return 'success';
      case 'market-insight': return 'warning';
      default: return 'medium';
    }
  }

  getPriorityColor(priority: string): string {
    switch (priority) {
      case 'high': return 'danger';
      case 'medium': return 'warning';
      case 'low': return 'success';
      default: return 'medium';
    }
  }

  getSessionStatusColor(status: string): string {
    switch (status) {
      case 'upcoming': return 'warning';
      case 'live': return 'danger';
      case 'completed': return 'success';
      default: return 'medium';
    }
  }

  getSessionStatusIcon(status: string): string {
    switch (status) {
      case 'upcoming': return 'time';
      case 'live': return 'videocam';
      case 'completed': return 'checkmark-circle';
      default: return 'help';
    }
  }

  // Time formatting
  getTimeAgo(timestamp: Date): string {
    const now = new Date();
    const diff = now.getTime() - timestamp.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  }

  getScheduledTime(scheduledTime: Date): string {
    const now = new Date();
    const diff = scheduledTime.getTime() - now.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h`;
    return 'Starting soon';
  }

  // Check if user has active subscriptions
  hasActiveSubscriptions(subscriptions: Service[]): boolean {
    return subscriptions.some(sub => 
      sub.id === 'travesting-exclusive' && sub.isPurchased
    );
  }

  // Navigate to services page
  goToServices() {
    this.router.navigate(['/services']);
  }

  // Join live session
  joinSession(session: LiveSession) {
    if (session.meetingLink) {
      window.open(session.meetingLink, '_blank');
    }
  }

  // Portfolio Methods
  loadPortfolio() {
    // Only load portfolio if KYC is verified
    if (!this.isKYCVerified) {
      console.log('TravestingExclusivePage: KYC not verified, skipping portfolio load');
      return;
    }
    
    const currentUserId = this.userSessionService.currentUserId;
    
    if (!currentUserId) {
      this.portfolioError = 'User not authenticated';
      this.holdings = [];
      this.filteredHoldings = [];
      return;
    }

    this.isLoadingPortfolio = true;
    this.portfolioError = null;

    this.firestoreService.getCollection<Holding>('holdings').subscribe({
      next: (holdings) => {
        this.holdings = holdings;
        this.applyFilters(); // Initialize filtered holdings
        this.isLoadingPortfolio = false;
        
        // Create charts after data loads and view is ready
        setTimeout(() => {
          if (this.selectedTab === 'portfolio') {
            this.generateCharts();
          }
        }, 300);
      },
      error: (error) => {
        console.error('TravestingExclusivePage: Error fetching holdings:', error);
        this.portfolioError = 'Failed to load holdings';
        this.isLoadingPortfolio = false;
      }
    });
  }

  refreshHoldings() {
    this.loadPortfolio();
  }

  // Pagination Methods
  getPaginatedHoldings(): Holding[] {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    return this.filteredHoldings.slice(startIndex, endIndex);
  }

  getTotalPages(): number {
    return Math.ceil(this.filteredHoldings.length / this.itemsPerPage) || 1;
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.getTotalPages()) {
      this.currentPage = page;
    }
  }

  onSearchChange(): void {
    this.currentPage = 1;
    this.applyFilters();
  }

  applyFilters(): void {
    let filtered = [...this.holdings];

    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      filtered = filtered.filter((holding) =>
        holding.name.toLowerCase().includes(term) ||
        holding.sector.toLowerCase().includes(term) ||
        holding.instrument.toLowerCase().includes(term) ||
        (holding.marketCapitalization && holding.marketCapitalization.toLowerCase().includes(term))
      );
    }

    this.filteredHoldings = filtered.sort((a, b) => (b.percentageOfHoldings || 0) - (a.percentageOfHoldings || 0));

    // Only regenerate charts if portfolio tab is active
    if (this.selectedTab === 'portfolio') {
      this.generateCharts();
    }
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.currentPage = 1;
    this.applyFilters();
  }

  ensureChartsCreated() {
    // Only create charts if portfolio tab is active
    if (this.selectedTab !== 'portfolio') {
      return;
    }

    // Ensure data is available
    if (this.filteredHoldings.length === 0 && this.holdings.length > 0) {
      this.filteredHoldings = [...this.holdings];
    }

    if (this.filteredHoldings.length === 0) {
      this.filteredHoldings = this.generateMockHoldings();
      this.holdings = [...this.filteredHoldings];
    }

    // Use generateCharts which has retry logic
    this.generateCharts();
  }

  private generateMockHoldings(): Holding[] {
    const mockHoldings: Holding[] = [
      {
        id: '1',
        name: 'Reliance Industries',
        instrument: 'RELIANCE',
        sector: 'Energy',
        percentageOfHoldings: 25.5,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Large Cap'
      },
      {
        id: '2',
        name: 'HDFC Bank',
        instrument: 'HDFCBANK',
        sector: 'Financials',
        percentageOfHoldings: 20.0,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Large Cap'
      },
      {
        id: '3',
        name: 'Infosys Limited',
        instrument: 'INFY',
        sector: 'Technology',
        percentageOfHoldings: 18.5,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Large Cap'
      },
      {
        id: '4',
        name: 'Tata Consultancy Services',
        instrument: 'TCS',
        sector: 'Technology',
        percentageOfHoldings: 15.0,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Large Cap'
      },
      {
        id: '5',
        name: 'Hindustan Unilever',
        instrument: 'HINDUNILVR',
        sector: 'Consumer Goods',
        percentageOfHoldings: 10.0,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Large Cap'
      },
      {
        id: '6',
        name: 'Bajaj Finance',
        instrument: 'BAJFINANCE',
        sector: 'Financials',
        percentageOfHoldings: 8.0,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Mid Cap'
      },
      {
        id: '7',
        name: 'Titan Company',
        instrument: 'TITAN',
        sector: 'Consumer Goods',
        percentageOfHoldings: 6.0,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Mid Cap'
      },
      {
        id: '8',
        name: 'Divi’s Laboratories',
        instrument: 'DIVISLAB',
        sector: 'Healthcare',
        percentageOfHoldings: 4.0,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Mid Cap'
      },
      {
        id: '9',
        name: 'Pidilite Industries',
        instrument: 'PIDILITIND',
        sector: 'Chemicals',
        percentageOfHoldings: 2.5,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Small Cap'
      },
      {
        id: '10',
        name: 'Deepak Nitrite',
        instrument: 'DEEPAKNTR',
        sector: 'Chemicals',
        percentageOfHoldings: 1.5,
        createdAt: new Date(),
        createdBy: 'admin',
        marketCapitalization: 'Small Cap'
      }
    ];

    return mockHoldings;
  }

  getTotalHoldings(): number {
    return this.filteredHoldings.length;
  }

  getTotalPercentage(): number {
    return this.filteredHoldings.reduce((sum, holding) => sum + (holding.percentageOfHoldings || 0), 0);
  }

  getUniqueSectors(): string[] {
    return Array.from(new Set(this.filteredHoldings.map(h => h.sector)));
  }

  trackByHoldingId(index: number, holding: Holding): string {
    return holding.id || holding.name || index.toString();
  }

  private generateCharts(): void {
    console.log('TravestingExclusivePage: generateCharts() called, selectedTab:', this.selectedTab);
    // Only generate charts if we're on the portfolio tab
    if (this.selectedTab !== 'portfolio') {
      console.log('TravestingExclusivePage: Not on portfolio tab, skipping chart generation');
      return;
    }
    
    // Use retry logic to ensure ViewChild references are available
    let attempts = 0;
    const maxAttempts = 10;
    const tryGenerateCharts = () => {
      attempts++;
      console.log(`TravestingExclusivePage: Chart generation attempt ${attempts}/${maxAttempts}`, {
        sectorChartRef: !!this.sectorChartRef?.nativeElement,
        marketCapChartRef: !!this.marketCapChartRef?.nativeElement,
        allocationChartRef: !!this.allocationChartRef?.nativeElement
      });
      
      if (this.sectorChartRef?.nativeElement && 
          this.marketCapChartRef?.nativeElement && 
          this.allocationChartRef?.nativeElement) {
        console.log('TravestingExclusivePage: All ViewChild refs available, creating charts');
        this.createSectorChart();
        this.createMarketCapChart();
        this.createAssetAllocationChart();
      } else if (attempts < maxAttempts) {
        setTimeout(tryGenerateCharts, 100);
      } else {
        console.warn('TravestingExclusivePage: Failed to create charts after', maxAttempts, 'attempts');
      }
    };
    
    // Start trying after a short delay
    setTimeout(tryGenerateCharts, 100);
  }


  private groupHoldingsBySector() {
    const sectorMap = new Map<string, { totalPercentage: number; count: number }>();
    
    this.filteredHoldings.forEach(holding => {
      const sector = holding.sector || 'Unknown';
      const existing = sectorMap.get(sector) || { totalPercentage: 0, count: 0 };
      sectorMap.set(sector, {
        totalPercentage: existing.totalPercentage + (holding.percentageOfHoldings || 0),
        count: existing.count + 1
      });
    });

    return Array.from(sectorMap.entries()).map(([sector, data]) => ({
      sector,
      totalPercentage: data.totalPercentage,
      count: data.count
    }));
  }

  private createSectorChart() {
    console.log('TravestingExclusivePage: createSectorChart() called', {
      hasRef: !!this.sectorChartRef?.nativeElement,
      filteredHoldingsCount: this.filteredHoldings.length
    });
    
    if (!this.sectorChartRef || !this.sectorChartRef.nativeElement || this.filteredHoldings.length === 0) {
      console.log('TravestingExclusivePage: Cannot create sector chart - missing refs or data');
      return;
    }

    // Destroy existing chart
    if (this.sectorChart) {
      this.sectorChart.destroy();
      this.sectorChart = null;
    }

    const sectorData = this.groupHoldingsBySector();
    const colors = this.generateColors(sectorData.length);

    const config: ChartConfiguration = {
      type: 'doughnut',
      data: {
        labels: sectorData.map(s => s.sector),
        datasets: [{
          data: sectorData.map(s => s.totalPercentage),
          backgroundColor: colors.map(c => `${c}CC`),
          borderColor: colors,
          borderWidth: 3,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 1500
        },
        plugins: {
          legend: {
            display: false,
            position: 'bottom',
            labels: {
              padding: 15,
              usePointStyle: true,
              font: {
                size: 12,
                weight: 'bold'
              }
            }
          },
          tooltip: {
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            titleColor: '#ffffff',
            bodyColor: '#ffffff',
            borderColor: 'rgba(255, 255, 255, 0.1)',
            borderWidth: 1,
            cornerRadius: 12,
            displayColors: true,
            callbacks: {
              title: (context) => sectorData[context[0].dataIndex].sector,
              label: (context) => {
                const sector = sectorData[context.dataIndex];
                return `Allocation: ${sector.totalPercentage.toFixed(2)}% (${sector.count} holding${sector.count !== 1 ? 's' : ''})`;
              }
            }
          }
        },
        layout: {
          padding: 20
        }
      }
    };

    this.sectorChart = new Chart(this.sectorChartRef.nativeElement, config);
    console.log('TravestingExclusivePage: Sector chart created successfully');
  }

  private normalizeMarketCap(cap: string): string {
    if (!cap) return 'Large Cap';
    const lower = cap.toLowerCase().trim();
    if (lower.includes('large')) return 'Large Cap';
    if (lower.includes('mid')) return 'Mid Cap';
    if (lower.includes('small')) return 'Small Cap';
    return 'Large Cap';
  }

  private createMarketCapChart() {
    if (!this.marketCapChartRef || !this.marketCapChartRef.nativeElement || this.filteredHoldings.length === 0) {
      return;
    }

    // Destroy existing chart
    if (this.marketCapchart) {
      this.marketCapchart.destroy();
      this.marketCapchart = null;
    }

    const capMap = new Map<string, { totalPercentage: number; count: number }>();

    this.filteredHoldings.forEach(holding => {
      if (holding.marketCapitalization) {
        const normalized = this.normalizeMarketCap(holding.marketCapitalization);
        const existing = capMap.get(normalized) || { totalPercentage: 0, count: 0 };
        capMap.set(normalized, {
          totalPercentage: existing.totalPercentage + (holding.percentageOfHoldings || 0),
          count: existing.count + 1
        });
      }
    });

    const labels: string[] = [];
    const data: number[] = [];
    const counts: number[] = [];

    capMap.forEach((value, key) => {
      if (value.totalPercentage > 0) {
        labels.push(key);
        data.push(value.totalPercentage);
        counts.push(value.count);
      }
    });

    if (labels.length === 0) {
      return;
    }

    const colors = [
      'rgba(59, 130, 246, 0.85)',
      'rgba(251, 191, 36, 0.85)',
      'rgba(239, 68, 68, 0.85)'
    ];

    const config: ChartConfiguration = {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors.slice(0, labels.length),
          borderColor: colors.slice(0, labels.length).map(c => c.replace('0.85', '1')),
          borderWidth: 3,
          hoverOffset: 10
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 1500
        },
        elements: {
          arc: {
            cutout: '70%' as any
          }
        },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              padding: 15,
              usePointStyle: true,
              font: {
                size: 12,
                weight: 'bold'
              }
            }
          },
          tooltip: {
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            titleColor: '#fff',
            bodyColor: '#fff',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            cornerRadius: 12,
            callbacks: {
              label: (context) => {
                const label = labels[context.dataIndex];
                const percentage = data[context.dataIndex];
                const count = counts[context.dataIndex];
                return `${label}: ${percentage.toFixed(2)}% (${count} holding${count !== 1 ? 's' : ''})`;
              }
            }
          }
        }
      } as ChartConfiguration['options']
    };

    this.marketCapchart = new Chart(this.marketCapChartRef.nativeElement, config);
  }

  private normalizeAssetType(type: string): string {
    if (!type) return 'Equity';
    const lower = type.toLowerCase().trim();
    if (lower.includes('equity') || lower.includes('stock') || lower.includes('share')) {
      return 'Equity';
    }
    if (lower.includes('debt') || lower.includes('bond') || lower.includes('fixed')) {
      return 'Debt';
    }
    if (lower.includes('commodit') || lower.includes('gold') || lower.includes('silver') || lower.includes('metal')) {
      return 'Commodities';
    }
    return type;
  }

  private createAssetAllocationChart() {
    if (!this.allocationChartRef || !this.allocationChartRef.nativeElement || this.filteredHoldings.length === 0) {
      return;
    }

    // Destroy existing chart
    if (this.allocationChart) {
      this.allocationChart.destroy();
      this.allocationChart = null;
    }

    const assetMap = new Map<string, number>();

    this.filteredHoldings.forEach(holding => {
      const instrument = this.normalizeAssetType(holding.instrument || 'Equity');
      const current = assetMap.get(instrument) || 0;
      assetMap.set(instrument, current + (holding.percentageOfHoldings || 0));
    });

    const labels: string[] = [];
    const data: number[] = [];

    assetMap.forEach((value, key) => {
      if (value > 0) {
        labels.push(key);
        data.push(value);
      }
    });

    if (labels.length === 0) {
      return;
    }

    const colors = this.generateColors(labels.length);
    const backgroundColor = colors.map(c => {
      if (c.startsWith('#')) {
        const r = parseInt(c.slice(1, 3), 16);
        const g = parseInt(c.slice(3, 5), 16);
        const b = parseInt(c.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, 0.85)`;
      } else if (c.startsWith('hsl')) {
        return c.replace('hsl(', 'hsla(').replace(')', ', 0.85)');
      }
      return c;
    });

    const config: ChartConfiguration = {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor,
          borderColor: colors,
          borderWidth: 3,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 1500 },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              padding: 15,
              usePointStyle: true,
              font: {
                size: 12,
                weight: 'bold'
              }
            }
          },
          tooltip: {
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            titleColor: '#fff',
            bodyColor: '#fff',
            borderColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            cornerRadius: 12,
            callbacks: {
              label: (context) => {
                const label = labels[context.dataIndex];
                const percentage = data[context.dataIndex];
                return `${label}: ${percentage.toFixed(2)}%`;
              }
            }
          }
        }
      }
    };

    this.allocationChart = new Chart(this.allocationChartRef.nativeElement, config);
  }

  private generateColors(count: number): string[] {
    const baseColors = [
      '#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6',
      '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'
    ];
    
    const colors: string[] = [];
    for (let i = 0; i < count; i++) {
      if (i < baseColors.length) {
        colors.push(baseColors[i]);
      } else {
        const hue = (i * 137.5) % 360;
        colors.push(`hsl(${hue}, 70%, 50%)`);
      }
    }
    return colors;
  }

  formatDate(value: any): string {
    if (!value) {
      return '-';
    }
    const date = value.toDate ? value.toDate() : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '-';
    }
    return date.toLocaleDateString();
  }

  private adjustBrightness(color: string, amount: number): string {
    const num = parseInt(color.replace("#", ""), 16);
    const amt = Math.round(2.55 * amount);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return "#" + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
      (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
      (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
  }

  // Stock Recommendations Methods
  private loadStockRecommendations() {
    // Only load recommendations if KYC is verified
    if (!this.isKYCVerified) {
      console.log('TravestingExclusivePage: KYC not verified, skipping recommendations load');
      return;
    }
    
    if (!this.currentUserId) {
      console.log('TravestingExclusivePage: No user ID found, cannot load recommendations');
      return;
    }

    this.isLoadingRecommendations = true;
    
    // Get stock recommendations from Firestore (only for subscribed users)
    this.stockRecommendations$ = combineLatest([
      this.userSubscriptions$,
      this.stockRecommendationsService.getStockRecommendations()
    ]).pipe(
      map(([subscriptions, recommendations]) => {
        const hasAccess = subscriptions.some(sub => 
          sub.id === 'travesting-exclusive' && sub.isPurchased
        );
        
        console.log('TravestingExclusivePage: Subscriptions:', subscriptions);
        console.log('TravestingExclusivePage: Has access:', hasAccess);
        console.log('TravestingExclusivePage: All recommendations:', recommendations);
        
        this.isLoadingRecommendations = false;
        
        // For debugging, show recommendations even without subscription
        // TODO: Remove this after debugging
        if (!hasAccess) {
          console.log('TravestingExclusivePage: No subscription access, but showing recommendations for debugging');
        }
        
        // Filter out stocks marked for deletion
        const activeRecommendations = recommendations.filter(rec => !rec.isMarkedForDeletion);
        console.log('TravestingExclusivePage: Active recommendations (excluding deleted):', activeRecommendations.length);
        console.log('TravestingExclusivePage: Showing all recommendations for exclusive users');
        return activeRecommendations;
      }),
      switchMap(recommendations => {
        if (recommendations.length === 0) return of([]);
        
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
        //           // Calculate upside potential
        //           upsidePotential: rec.currentPrice ? ((rec.targetPrice - rec.currentPrice) / rec.currentPrice) * 100 : 0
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
        return of(recommendations);
      })
    );
    
    // Initialize filtered recommendations
    this.filteredRecommendations$ = this.stockRecommendations$;
  }

  // Stock recommendations are now fetched from Firestore in real-time

  filterRecommendations(filter: string) {
    this.selectedFilter = filter;
    
    this.filteredRecommendations$ = this.stockRecommendations$.pipe(
      map(recommendations => {
        if (filter === 'all') {
          return recommendations;
        } else if (filter === 'buy') {
          return recommendations.filter(r => r.recommendation === 'BUY');
        } else if (filter === 'sell') {
          return recommendations.filter(r => r.recommendation === 'SELL');
        } else {
          // For sector filtering, we'll need to add sector field to our Firestore data
          // For now, return all recommendations
          return recommendations;
        }
      })
    );
  }


  // Helper methods for the new data structure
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

  getRiskLevel(riskLevel: string): number {
    switch (riskLevel) {
      case 'low': return 1;
      case 'medium': return 2;
      case 'high': return 3;
      default: return 2;
    }
  }

  // Time formatting for stock recommendations
  getTimeAgoStock(timestamp: any): string {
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

  getPotentialPercentage(stock: any): number {
    const entryPrice = stock.entryPrice || stock.currentPrice;
    if (!entryPrice || !stock.targetPrice) return 0;
    
    return ((stock.targetPrice - entryPrice) / entryPrice) * 100;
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

  formatMarketCap(marketCap: number | undefined): string {
    if (!marketCap) return '₹0';
    if (marketCap >= 1000000000000) {
      return `₹${(marketCap / 1000000000000).toFixed(2)}T`;
    } else if (marketCap >= 1000000000) {
      return `₹${(marketCap / 1000000000).toFixed(2)}B`;
    }
    return `₹${marketCap}`;
  }

  formatVolume(volume: number | undefined): string {
    if (!volume) return '0';
    if (volume >= 1000000) {
      return `${(volume / 1000000).toFixed(2)}M`;
    } else if (volume >= 1000) {
      return `${(volume / 1000).toFixed(2)}K`;
    }
    return volume.toString();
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

  // Mutual Funds Methods
  private loadMutualFunds() {
    // Only load mutual funds if KYC is verified
    if (!this.isKYCVerified) {
      console.log('TravestingExclusivePage: KYC not verified, skipping mutual funds load');
      return;
    }
    
    const currentUserId = this.userSessionService.currentUserId;
    
    if (!currentUserId) {
      console.log('TravestingExclusivePage: No user ID found, cannot load mutual funds');
      this.mutualFundsError = 'User not authenticated';
      return;
    }

    console.log('TravestingExclusivePage: Loading mutual funds for user:', currentUserId);
    this.isLoadingMutualFunds = true;
    this.mutualFundsError = null;

    // Fetch mutual funds from the mutualFunds collection
    this.firestoreService.getCollection<MutualFund>('mutualFunds').subscribe({
      next: (mutualFunds) => {
        console.log('TravestingExclusivePage: Mutual funds fetched successfully:', mutualFunds);
        this.mutualFunds = mutualFunds;
        this.applyMutualFundsFilters();
        this.isLoadingMutualFunds = false;
        
        // Create chart after data loads and view is ready
        let attempts = 0;
        const maxAttempts = 10;
        const tryCreateChart = () => {
          attempts++;
          if (this.selectedTab === 'mutual-funds' && this.mutualFundChartRef?.nativeElement) {
            this.createMutualFundChart();
          } else if (attempts < maxAttempts) {
            setTimeout(tryCreateChart, 100);
          }
        };
        setTimeout(tryCreateChart, 200);
      },
      error: (error) => {
        console.error('TravestingExclusivePage: Error fetching mutual funds:', error);
        this.mutualFundsError = 'Failed to load mutual funds';
        this.isLoadingMutualFunds = false;
      }
    });
  }

  applyMutualFundsFilters(): void {
    let filtered = [...this.mutualFunds];
    
    if (this.mutualFundsSearchTerm) {
      const term = this.mutualFundsSearchTerm.toLowerCase();
      filtered = filtered.filter((fund) =>
        fund.fundName.toLowerCase().includes(term) ||
        fund.category.toLowerCase().includes(term) ||
        fund.role.toLowerCase().includes(term)
      );
    }
    
    this.filteredMutualFunds = filtered.sort((a, b) => (b.portfolioWeight || 0) - (a.portfolioWeight || 0));
    
    // Only create chart if we're on the mutual funds tab and ViewChild is available
    if (this.selectedTab === 'mutual-funds') {
      setTimeout(() => {
        if (this.mutualFundChartRef?.nativeElement) {
          this.createMutualFundChart();
        }
      }, 100);
    }
  }

  onMutualFundsSearchChange(): void {
    this.mutualFundsCurrentPage = 1;
    this.applyMutualFundsFilters();
  }

  clearMutualFundsFilters(): void {
    this.mutualFundsSearchTerm = '';
    this.mutualFundsCurrentPage = 1;
    this.applyMutualFundsFilters();
  }

  getPaginatedMutualFunds(): MutualFund[] {
    const startIndex = (this.mutualFundsCurrentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    return this.filteredMutualFunds.slice(startIndex, endIndex);
  }

  getMutualFundsTotalPages(): number {
    return Math.ceil(this.filteredMutualFunds.length / this.itemsPerPage);
  }

  goToMutualFundsPage(page: number): void {
    if (page >= 1 && page <= this.getMutualFundsTotalPages()) {
      this.mutualFundsCurrentPage = page;
    }
  }

  getTotalMutualFundsWeight(): number {
    return this.filteredMutualFunds.reduce((sum, fund) => sum + (fund.portfolioWeight || 0), 0);
  }

  refreshMutualFunds(): void {
    this.loadMutualFunds();
  }

  private createMutualFundChart() {
    // Check if ViewChild is available and data exists
    if (!this.mutualFundChartRef || !this.mutualFundChartRef.nativeElement) {
      console.log('TravestingExclusivePage: Chart ref not available yet');
      return;
    }

    if (this.filteredMutualFunds.length === 0) {
      console.log('TravestingExclusivePage: No mutual funds data to display');
      return;
    }

    // Destroy existing chart
    if (this.mutualFundChart) {
      this.mutualFundChart.destroy();
      this.mutualFundChart = null;
    }

    // Prepare data for pie chart
    const labels = this.filteredMutualFunds.map(fund => fund.fundName);
    const data = this.filteredMutualFunds.map(fund => fund.portfolioWeight || 0);
    
    // Validate data
    if (data.every(val => val === 0)) {
      console.log('TravestingExclusivePage: All portfolio weights are zero');
      return;
    }
    
    // Generate colors
    const colors = this.generateColors(this.filteredMutualFunds.length);
    const backgroundColor = colors.map(c => {
      if (c.startsWith('#')) {
        const r = parseInt(c.slice(1, 3), 16);
        const g = parseInt(c.slice(3, 5), 16);
        const b = parseInt(c.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, 0.8)`;
      }
      return c;
    });

    try {
      const config: ChartConfiguration = {
        type: 'pie',
        data: {
          labels,
          datasets: [{
            data,
            backgroundColor,
            borderColor: colors,
            borderWidth: 3,
            hoverOffset: 8
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: 1500
          },
          plugins: {
            legend: {
              display: true,
              position: 'right',
              labels: {
                padding: 15,
                usePointStyle: true,
                font: {
                  size: 11,
                  weight: 'bold'
                },
                boxWidth: 12
              }
            },
            tooltip: {
              backgroundColor: 'rgba(0, 0, 0, 0.8)',
              titleColor: '#ffffff',
              bodyColor: '#ffffff',
              borderColor: 'rgba(255, 255, 255, 0.1)',
              borderWidth: 1,
              cornerRadius: 12,
              callbacks: {
                label: (context) => {
                  const fund = this.filteredMutualFunds[context.dataIndex];
                  return [
                    `${fund.fundName}`,
                    `Portfolio Weight: ${fund.portfolioWeight.toFixed(2)}%`,
                    `Category: ${fund.category}`,
                    `Expense Ratio: ${fund.expenseRatio.toFixed(2)}%`
                  ];
                }
              }
            }
          },
          layout: {
            padding: 20
          }
        }
      };

      this.mutualFundChart = new Chart(this.mutualFundChartRef.nativeElement, config);
      console.log('TravestingExclusivePage: Mutual fund chart created successfully');
    } catch (error) {
      console.error('TravestingExclusivePage: Error creating mutual fund chart:', error);
    }
  }

  showMutualFundsPortfolioReport() {
    // Check if device is mobile
    if (this.isMobileDevice()) {
      this.showMobilePdfRestriction = true;
      return;
    }
    
    this.showMutualFundsPdfViewer = true;
  }

  closeMutualFundsPdfViewer() {
    this.showMutualFundsPdfViewer = false;
  }

  isMobileDevice(): boolean {
    // Check if running on Capacitor (iOS/Android)
    const platform = Capacitor.getPlatform();
    if (platform === 'ios' || platform === 'android') {
      return true;
    }
    
    // Fallback: Check window width for mobile browsers
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      return true;
    }
    
    // Check user agent as additional fallback
    if (typeof navigator !== 'undefined') {
      const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
      return /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent.toLowerCase());
    }
    
    return false;
  }

  closeMobilePdfRestriction() {
    this.showMobilePdfRestriction = false;
  }
}
