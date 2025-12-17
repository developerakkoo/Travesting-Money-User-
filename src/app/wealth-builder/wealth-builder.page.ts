import { Component, OnInit, ViewChild, ElementRef, AfterViewInit, OnDestroy } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FirebaseFirestoreService } from '../services/firebase-firestore.service';
import { UserSessionService } from '../services/user-session.service';
import { UserManagementService } from '../services/user-management.service';
import { KYCService } from '../services/kyc.service';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { firstValueFrom, Subscription } from 'rxjs';
import { AlertController } from '@ionic/angular';
import { Timestamp } from '@angular/fire/firestore';
import { Capacitor } from '@capacitor/core';

interface Holding {
  id?: string;
  createdAt: any; // Timestamp
  createdBy: string;
  instrument: string;
  name: string;
  percentageOfHoldings: number;
  sector: string;
  marketCapitalization?: string; // "Large Cap", "Mid Cap", "Small Cap"
  [key: string]: any;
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
  selector: 'app-wealth-builder',
  templateUrl: './wealth-builder.page.html',
  styleUrls: ['./wealth-builder.page.scss'],
  standalone: false,
})
export class WealthBuilderPage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('sectorChart', { static: false }) sectorChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('marketCapChart', { static: false }) marketCapChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('allocationChart', { static: false }) allocationChartRef!: ElementRef<HTMLCanvasElement>;
  @ViewChild('mutualFundChart', { static: false }) mutualFundChartRef!: ElementRef<HTMLCanvasElement>;
  
  holdings: Holding[] = [];
  filteredHoldings: Holding[] = [];
  mutualFunds: MutualFund[] = [];
  filteredMutualFunds: MutualFund[] = [];
  isLoading = false;
  isLoadingMutualFunds = false;
  error: string | null = null;
  mutualFundsError: string | null = null;
  currentUserId: string | null = null;
  
  // Segment/Tab selection
  selectedSegment: 'portfolio' | 'mutual-funds' = 'portfolio';
  
  // Pagination and Search
  searchTerm = '';
  mutualFundsSearchTerm = '';
  currentPage = 1;
  mutualFundsCurrentPage = 1;
  itemsPerPage = 10;
  
  private sectorChart: Chart | null = null;
  private marketCapchart: Chart | null = null;
  private allocationChart: Chart | null = null;
  private mutualFundChart: Chart | null = null;

  isKYCVerified = false;
  showKYCMessage = false;
  private kycSubscription: Subscription | null = null;

  // PDF Viewer
  showPdfViewer = false;
  showMutualFundsPdfViewer = false;
  pdfSource: SafeResourceUrl;
  mutualFundsPdfSource: SafeResourceUrl;
  showMobilePdfRestriction = false;

  // PDF Security
  private securityEnabled = false;
  private devToolsCheckInterval: any = null;
  private securityEventListeners: Array<{ element: any; event: string; handler: any }> = [];
  private modalOpened = false;
  screenshotDetected = false; // Public for template access
  private originalPrint: any = null;
  private originalGetSelection: any = null;
  private screenshotCheckInterval: any = null;
  private devToolsDetectionActive = false;

  constructor(
    private firestoreService: FirebaseFirestoreService,
    private userSessionService: UserSessionService,
    private userManagementService: UserManagementService,
    private alertController: AlertController,
    private kycService: KYCService,
    private sanitizer: DomSanitizer
  ) {
    Chart.register(...registerables);
    // Sanitize the PDF URLs with parameters for proper scrolling and navigation
    // view=FitH - fit to page width
    // pagemode=none - no side panel
    // toolbar=1 - show toolbar
    // scrollbar=1 - enable scrollbar
    // zoom=page-width - fit to page width for mobile
    const pdfUrl = 'assets/portfolio.pdf#toolbar=1&navpanes=0&scrollbar=1&view=FitH&zoom=page-width';
    this.pdfSource = this.sanitizer.bypassSecurityTrustResourceUrl(pdfUrl);
    
    const mutualFundsPdfUrl = 'assets/Mutual Fund Portfolio.pdf#toolbar=1&navpanes=0&scrollbar=1&view=FitH&zoom=page-width';
    this.mutualFundsPdfSource = this.sanitizer.bypassSecurityTrustResourceUrl(mutualFundsPdfUrl);
  }

  async ngOnInit() {
    this.currentUserId = this.userSessionService.currentUserId;
    
    // Initialize KYC service for current user
    if (this.currentUserId) {
      this.kycService.initializeForUser(this.currentUserId);
    }

    // Subscribe to KYC status changes
    this.kycSubscription = this.kycService.kycStatus$.subscribe(status => {
      if (status) {
        this.isKYCVerified = status.isVerified;
        this.showKYCMessage = !this.isKYCVerified;
        
        // If KYC is verified and holdings haven't been loaded, load them
        if (this.isKYCVerified && this.holdings.length === 0 && !this.isLoading) {
          this.loadHoldings();
        }
        
        console.log('WealthBuilderPage: KYC status updated from service:', status);
      } else {
        this.isKYCVerified = false;
        this.showKYCMessage = true;
      }
    });
    
    // Check KYC verification status initially
    await this.checkKYCVerification();
    
    if (this.isKYCVerified) {
      this.loadHoldings();
      this.loadMutualFunds();
    } else {
      this.showKYCMessage = true;
      // Disable page content
      this.isLoading = false;
    }
  }

  ngOnDestroy() {
    if (this.kycSubscription) {
      this.kycSubscription.unsubscribe();
    }
    // Clean up security listeners
    this.disablePdfSecurity();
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
      this.showKYCMessage = true;
    }
  }

  navigateToKYC() {
    // Navigate to KYC verification page or dashboard
    window.location.href = '/services';
  }

  ngAfterViewInit() {
    // Chart will be created after data loads
  }

  private loadHoldings() {
    const currentUserId = this.userSessionService.currentUserId;
    
    if (!currentUserId) {
      console.log('WealthBuilderPage: No user ID found, cannot load holdings');
      this.error = 'User not authenticated';
      return;
    }

    console.log('WealthBuilderPage: Loading holdings for user:', currentUserId);
    this.isLoading = true;
    this.error = null;

    // Fetch holdings from the holdings collection
    this.firestoreService.getCollection<Holding>('holdings').subscribe({
      next: (holdings) => {
        console.log('WealthBuilderPage: Holdings fetched successfully:', holdings);
        this.holdings = holdings;
        this.applyFilters(); // Initialize filtered holdings
        this.isLoading = false;
        
        // Create charts after data loads and view is ready
        setTimeout(() => {
          if (this.selectedSegment === 'portfolio') {
            this.generateCharts();
          }
        }, 300);
        
        // Log detailed holdings information
        if (holdings.length > 0) {
          console.log('WealthBuilderPage: Holdings summary:');
          holdings.forEach((holding, index) => {
            console.log(`  ${index + 1}. ${holding.name} (${holding.instrument}): ${holding.percentageOfHoldings}% - ${holding.sector}`);
            console.log(`     Created by: ${holding.createdBy} on ${holding.createdAt?.toDate?.() || holding.createdAt}`);
          });
          
          const totalPercentage = holdings.reduce((sum, holding) => sum + (holding.percentageOfHoldings || 0), 0);
          console.log(`WealthBuilderPage: Total percentage: ${totalPercentage}%`);
        } else {
          console.log('WealthBuilderPage: No holdings found');
        }
      },
      error: (error) => {
        console.error('WealthBuilderPage: Error fetching holdings:', error);
        this.error = 'Failed to load holdings';
        this.isLoading = false;
      }
    });
  }

  refreshHoldings() {
    console.log('WealthBuilderPage: Refreshing holdings data');
    this.loadHoldings();
  }

  refreshMutualFunds() {
    console.log('WealthBuilderPage: Refreshing mutual funds data');
    this.loadMutualFunds();
  }

  onSegmentChange(event: any) {
    this.selectedSegment = event.detail.value;
    if (this.selectedSegment === 'mutual-funds') {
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
    } else if (this.selectedSegment === 'portfolio') {
      // Recreate portfolio charts when switching back to portfolio tab
      if (this.holdings.length > 0) {
        setTimeout(() => {
          this.generateCharts();
        }, 200);
      }
    }
  }

  private loadMutualFunds() {
    const currentUserId = this.userSessionService.currentUserId;
    
    if (!currentUserId) {
      console.log('WealthBuilderPage: No user ID found, cannot load mutual funds');
      this.mutualFundsError = 'User not authenticated';
      return;
    }

    console.log('WealthBuilderPage: Loading mutual funds for user:', currentUserId);
    this.isLoadingMutualFunds = true;
    this.mutualFundsError = null;

    // Fetch mutual funds from the mutualFunds collection
    this.firestoreService.getCollection<MutualFund>('mutualFunds').subscribe({
      next: (mutualFunds) => {
        console.log('WealthBuilderPage: Mutual funds fetched successfully:', mutualFunds);
        this.mutualFunds = mutualFunds;
        this.applyMutualFundsFilters();
        this.isLoadingMutualFunds = false;
        
        // Create chart after data loads and view is ready
        // Use multiple attempts to ensure ViewChild is available
        let attempts = 0;
        const maxAttempts = 10;
        const tryCreateChart = () => {
          attempts++;
          if (this.selectedSegment === 'mutual-funds' && this.mutualFundChartRef?.nativeElement) {
            this.createMutualFundChart();
          } else if (attempts < maxAttempts) {
            setTimeout(tryCreateChart, 100);
          }
        };
        setTimeout(tryCreateChart, 200);
      },
      error: (error) => {
        console.error('WealthBuilderPage: Error fetching mutual funds:', error);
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
    if (this.selectedSegment === 'mutual-funds') {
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

  private createMutualFundChart() {
    // Check if ViewChild is available and data exists
    if (!this.mutualFundChartRef || !this.mutualFundChartRef.nativeElement) {
      console.log('WealthBuilderPage: Chart ref not available yet');
      return;
    }

    if (this.filteredMutualFunds.length === 0) {
      console.log('WealthBuilderPage: No mutual funds data to display');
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
      console.log('WealthBuilderPage: All portfolio weights are zero');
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
      console.log('WealthBuilderPage: Mutual fund chart created successfully');
    } catch (error) {
      console.error('WealthBuilderPage: Error creating mutual fund chart:', error);
    }
  }

  // Pagination Methods
  getPaginatedHoldings(): Holding[] {
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = startIndex + this.itemsPerPage;
    return this.filteredHoldings.slice(startIndex, endIndex);
  }

  getTotalPages(): number {
    return Math.ceil(this.filteredHoldings.length / this.itemsPerPage);
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.getTotalPages()) {
      this.currentPage = page;
    }
  }

  // Search and Filter Methods
  onSearchChange(): void {
    this.currentPage = 1; // Reset to first page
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
        (holding.marketCapitalization && 
         holding.marketCapitalization.toLowerCase().includes(term))
      );
    }
    
    this.filteredHoldings = filtered.sort((a, b) => (b.percentageOfHoldings || 0) - (a.percentageOfHoldings || 0));
    this.generateCharts(); // Update charts with filtered data
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.currentPage = 1;
    this.applyFilters();
  }

  // Chart Generation (using filtered holdings)
  generateCharts(): void {
    // Only generate charts if we're on the portfolio tab
    if (this.selectedSegment !== 'portfolio') {
      return;
    }
    
    // Use retry logic to ensure ViewChild references are available
    let attempts = 0;
    const maxAttempts = 10;
    const tryGenerateCharts = () => {
      attempts++;
      if (this.sectorChartRef?.nativeElement && 
          this.marketCapChartRef?.nativeElement && 
          this.allocationChartRef?.nativeElement) {
        this.createSectorChart();
        this.createMarketCapChart();
        this.createAssetAllocationChart();
      } else if (attempts < maxAttempts) {
        setTimeout(tryGenerateCharts, 100);
      }
    };
    
    // Start trying after a short delay
    setTimeout(tryGenerateCharts, 100);
  }

  private groupHoldingsBySector(): Array<{ sector: string; totalPercentage: number; count: number }> {
    const sectorMap = new Map<string, { totalPercentage: number; count: number }>();
    
    // Sum percentageOfHoldings by sector (weighted by percentage, not count)
    this.filteredHoldings.forEach(holding => {
      const sector = holding.sector || 'Unknown';
      const percentage = holding.percentageOfHoldings || 0;
      const existing = sectorMap.get(sector) || { totalPercentage: 0, count: 0 };
      sectorMap.set(sector, {
        totalPercentage: existing.totalPercentage + percentage, // Sum of percentages (weighted)
        count: existing.count + 1
      });
    });
    
    return Array.from(sectorMap.entries()).map(([sector, data]) => ({
      sector,
      totalPercentage: data.totalPercentage, // This is the sum of percentageOfHoldings for this sector
      count: data.count
    }));
  }

  private createSectorChart() {
    if (!this.sectorChartRef || !this.sectorChartRef.nativeElement || this.filteredHoldings.length === 0) {
      return;
    }

    // Destroy existing chart
    if (this.sectorChart) {
      this.sectorChart.destroy();
      this.sectorChart = null;
    }

    // Group holdings by sector
    const sectorData = this.groupHoldingsBySector();
    
    // Generate colors for each sector
    const colors = this.generateColors(sectorData.length);
    
    const config: ChartConfiguration = {
      type: 'doughnut',
      data: {
        labels: sectorData.map((s: { sector: string; totalPercentage: number; count: number }) => s.sector),
        datasets: [{
          data: sectorData.map((s: { sector: string; totalPercentage: number; count: number }) => s.totalPercentage),
          backgroundColor: [
            'rgba(99, 102, 241, 0.8)',   // Indigo
            'rgba(34, 197, 94, 0.8)',    // Green
            'rgba(251, 146, 60, 0.8)',   // Orange
            'rgba(236, 72, 153, 0.8)',   // Pink
            'rgba(139, 92, 246, 0.8)',   // Purple
            'rgba(6, 182, 212, 0.8)',    // Cyan
            'rgba(34, 211, 238, 0.8)',   // Sky
            'rgba(16, 185, 129, 0.8)',   // Emerald
            'rgba(245, 101, 101, 0.8)',  // Red
            'rgba(251, 191, 36, 0.8)'    // Yellow
          ],
          borderColor: [
            'rgba(99, 102, 241, 1)',     // Indigo
            'rgba(34, 197, 94, 1)',      // Green
            'rgba(251, 146, 60, 1)',     // Orange
            'rgba(236, 72, 153, 1)',     // Pink
            'rgba(139, 92, 246, 1)',     // Purple
            'rgba(6, 182, 212, 1)',      // Cyan
            'rgba(34, 211, 238, 1)',     // Sky
            'rgba(16, 185, 129, 1)',     // Emerald
            'rgba(245, 101, 101, 1)',    // Red
            'rgba(251, 191, 36, 1)'      // Yellow
          ],
          borderWidth: 3,
          hoverOffset: 8,
          hoverBorderWidth: 4,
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
            display: false // We'll use custom legend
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
              title: (context) => {
                return sectorData[context[0].dataIndex].sector;
              },
              label: (context) => {
                const sector = sectorData[context.dataIndex];
                // Show percentage allocation (weighted by percentageOfHoldings)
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
  }

  
  private normalizeMarketCap(cap: string): string {
    if (!cap) return 'Large Cap';
    const capLower = cap.toLowerCase().trim();
    if (capLower.includes('large') || capLower.includes('largecap') || capLower.includes('large-cap')) {
      return 'Large Cap';
    }
    if (capLower.includes('mid') || capLower.includes('midcap') || capLower.includes('mid-cap')) {
      return 'Mid Cap';
    }
    if (capLower.includes('small') || capLower.includes('smallcap') || capLower.includes('small-cap')) {
      return 'Small Cap';
    }
    // Default to Large Cap if unknown
    return 'Large Cap';
  }

  private createMarketCapChart() {
    if (!this.marketCapChartRef || !this.marketCapChartRef.nativeElement || !this.filteredHoldings?.length) {
      return;
    }
  
    // Destroy previous chart
    if (this.marketCapchart) {
      this.marketCapchart.destroy();
      this.marketCapchart = null;
    }
  
    // Group holdings by market cap and sum percentageOfHoldings (weighted by percentage, not count)
    // Use ONLY the marketCapitalization field - no fallback calculations
    const capMap = new Map<string, { totalPercentage: number; count: number }>();
    
    this.filteredHoldings.forEach(h => {
      // Only use marketCapitalization field if it exists
      if (h.marketCapitalization) {
        const normalizedCap = this.normalizeMarketCap(h.marketCapitalization);
        const existing = capMap.get(normalizedCap) || { totalPercentage: 0, count: 0 };
        capMap.set(normalizedCap, {
          totalPercentage: existing.totalPercentage + (h.percentageOfHoldings || 0),
          count: existing.count + 1
        });
      }
    });
  
    // Only show categories that have values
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
  
    // Debug logging
    console.log('Market Cap Chart Data:');
    capMap.forEach((value, key) => {
      console.log(`  ${key}: ${value.totalPercentage.toFixed(2)}% (${value.count} holdings)`);
    });
    console.log(`Total Market Cap Allocation: ${data.reduce((sum, val) => sum + val, 0).toFixed(2)}%`);
  
    // If no data, return early
    if (labels.length === 0) {
      return;
    }
  
    const colors = [
      'rgba(59, 130, 246, 0.85)',   // Blue - Large Cap
      'rgba(251, 191, 36, 0.85)',   // Yellow - Mid Cap
      'rgba(239, 68, 68, 0.85)'     // Red - Small Cap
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
          hoverOffset: 10,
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
    const typeLower = type.toLowerCase().trim();
    if (typeLower.includes('equity') || typeLower.includes('stock') || typeLower.includes('share')) {
      return 'Equity';
    }
    if (typeLower.includes('debt') || typeLower.includes('bond') || typeLower.includes('fixed')) {
      return 'Debt';
    }
    if (typeLower.includes('commodit') || typeLower.includes('gold') || typeLower.includes('silver') || typeLower.includes('metal')) {
      return 'Commodities';
    }
    // Default to Equity if unknown
    return 'Equity';
  }

  private createAssetAllocationChart() {
    if (!this.allocationChartRef || !this.allocationChartRef.nativeElement || !this.filteredHoldings?.length) {
      return;
    }
  
    // Destroy previous chart
    if (this.allocationChart) {
      this.allocationChart.destroy();
      this.allocationChart = null;
    }
  
    // Group holdings by instrument type and sum percentageOfHoldings (weighted by percentage, not count)
    const assetMap = new Map<string, number>();
    
    this.filteredHoldings.forEach(h => {
      // Use the actual instrument value, default to 'Equity' if not provided
      const instrument = h.instrument || 'Equity';
      // Sum percentageOfHoldings for each instrument type (weighted)
      const currentPercentage = assetMap.get(instrument) || 0;
      assetMap.set(instrument, currentPercentage + (h.percentageOfHoldings || 0));
    });
  
    // Only show categories that have values
    const labels: string[] = [];
    const data: number[] = [];
    assetMap.forEach((value, key) => {
      if (value > 0) {
        labels.push(key);
        data.push(value);
      }
    });
  
    // If no data, return early
    if (labels.length === 0) {
      return;
    }
  
    // Generate colors dynamically based on number of instrument types
    const colors = this.generateColors(labels.length);
    
    // Convert colors to rgba with transparency
    const backgroundColor = colors.map(c => {
      if (c.startsWith('#')) {
        // Convert hex to rgba with 0.85 opacity
        const r = parseInt(c.slice(1, 3), 16);
        const g = parseInt(c.slice(3, 5), 16);
        const b = parseInt(c.slice(5, 7), 16);
        return `rgba(${r}, ${g}, ${b}, 0.85)`;
      } else if (c.startsWith('hsl')) {
        // Convert hsl to rgba with 0.85 opacity
        return c.replace('hsl(', 'hsla(').replace(')', ', 0.85)');
      } else {
        // Fallback for other formats
        return c;
      }
    });
  
    const config: ChartConfiguration = {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: backgroundColor,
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
        // Generate additional colors if needed
        const hue = (i * 137.5) % 360;
        colors.push(`hsl(${hue}, 70%, 50%)`);
      }
    }
    return colors;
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

  getTotalPercentage(): number {
    return this.filteredHoldings.reduce((sum, holding) => sum + (holding.percentageOfHoldings || 0), 0);
  }

  getTotalHoldings(): number {
    return this.filteredHoldings.length;
  }

  formatDate(date: any): string {
    if (!date) return 'Unknown date';
    
    try {
      let dateObj: Date;
      
      if (date.toDate && typeof date.toDate === 'function') {
        dateObj = date.toDate();
      } else if (date instanceof Date) {
        dateObj = date;
      } else {
        dateObj = new Date(date);
      }
      
      return dateObj.toLocaleDateString('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    } catch (error) {
      console.error('Error formatting date:', error);
      return 'Unknown date';
    }
  }

  // CRUD Operations for Holdings
  async addHolding() {
    const alert = await this.alertController.create({
      header: 'Add Holding',
      inputs: [
        {
          name: 'name',
          type: 'text',
          placeholder: 'Company Name',
          attributes: { required: true }
        },
        {
          name: 'sector',
          type: 'text',
          placeholder: 'Sector (e.g., Financial, Technology)',
          attributes: { required: true }
        },
        {
          name: 'instrument',
          type: 'text',
          placeholder: 'Instrument (e.g., Equity, ETF, Debt)',
          attributes: { required: true }
        },
        {
          name: 'percentageOfHoldings',
          type: 'number',
          placeholder: 'Percentage (e.g., 15.5)',
          attributes: { required: true, min: 0, max: 100, step: 0.1 }
        },
        {
          name: 'marketCapitalization',
          type: 'text',
          placeholder: 'Market Cap (Large Cap, Mid Cap, Small Cap)',
          attributes: { required: false }
        }
      ],
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel'
        },
        {
          text: 'Add',
          handler: async (data) => {
            if (data.name && data.sector && data.instrument && data.percentageOfHoldings) {
              const newHolding: Partial<Holding> = {
                name: data.name,
                sector: data.sector,
                instrument: data.instrument,
                percentageOfHoldings: parseFloat(data.percentageOfHoldings),
                marketCapitalization: data.marketCapitalization || undefined,
                createdBy: this.currentUserId || 'user',
                createdAt: Timestamp.now()
              };
              
              try {
                await this.firestoreService.addDocument('holdings', newHolding);
                this.loadHoldings(); // Reload holdings
              } catch (error) {
                console.error('Error adding holding:', error);
                const errorAlert = await this.alertController.create({
                  header: 'Error',
                  message: 'Failed to add holding. Please try again.',
                  buttons: ['OK']
                });
                await errorAlert.present();
              }
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async editHolding(holding: Holding) {
    const alert = await this.alertController.create({
      header: 'Edit Holding',
      inputs: [
        {
          name: 'name',
          type: 'text',
          placeholder: 'Company Name',
          value: holding.name,
          attributes: { required: true }
        },
        {
          name: 'sector',
          type: 'text',
          placeholder: 'Sector',
          value: holding.sector,
          attributes: { required: true }
        },
        {
          name: 'instrument',
          type: 'text',
          placeholder: 'Instrument',
          value: holding.instrument,
          attributes: { required: true }
        },
        {
          name: 'percentageOfHoldings',
          type: 'number',
          placeholder: 'Percentage',
          value: holding.percentageOfHoldings.toString(),
          attributes: { required: true, min: 0, max: 100, step: 0.1 }
        },
        {
          name: 'marketCapitalization',
          type: 'text',
          placeholder: 'Market Cap',
          value: holding.marketCapitalization || '',
          attributes: { required: false }
        }
      ],
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel'
        },
        {
          text: 'Save',
          handler: async (data) => {
            if (holding.id && data.name && data.sector && data.instrument && data.percentageOfHoldings) {
              const updatedHolding: Partial<Holding> = {
                name: data.name,
                sector: data.sector,
                instrument: data.instrument,
                percentageOfHoldings: parseFloat(data.percentageOfHoldings),
                marketCapitalization: data.marketCapitalization || undefined
              };
              
              try {
                await this.firestoreService.updateDocument('holdings', holding.id, updatedHolding);
                this.loadHoldings(); // Reload holdings
              } catch (error) {
                console.error('Error updating holding:', error);
                const errorAlert = await this.alertController.create({
                  header: 'Error',
                  message: 'Failed to update holding. Please try again.',
                  buttons: ['OK']
                });
                await errorAlert.present();
              }
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async deleteHolding(holding: Holding) {
    const alert = await this.alertController.create({
      header: 'Delete Holding',
      message: `Are you sure you want to delete ${holding.name}?`,
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel'
        },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            if (holding.id) {
              try {
                await this.firestoreService.deleteDocument('holdings', holding.id);
                this.loadHoldings(); // Reload holdings
              } catch (error) {
                console.error('Error deleting holding:', error);
                const errorAlert = await this.alertController.create({
                  header: 'Error',
                  message: 'Failed to delete holding. Please try again.',
                  buttons: ['OK']
                });
                await errorAlert.present();
              }
            }
          }
        }
      ]
    });

    await alert.present();
  }

  bulkImportHoldings() {
    // Predefined holdings for demonstration
    const mockHoldings: Partial<Holding>[] = [
      { name: 'HDFC Bank Ltd', sector: 'Financial', instrument: 'Equity', percentageOfHoldings: 15, marketCapitalization: 'Large Cap', createdBy: this.currentUserId || 'user', createdAt: Timestamp.now() },
      { name: 'Reliance Industries', sector: 'Energy', instrument: 'Equity', percentageOfHoldings: 12, marketCapitalization: 'Large Cap', createdBy: this.currentUserId || 'user', createdAt: Timestamp.now() },
      { name: 'TCS', sector: 'Technology', instrument: 'Equity', percentageOfHoldings: 10, marketCapitalization: 'Large Cap', createdBy: this.currentUserId || 'user', createdAt: Timestamp.now() },
      { name: 'Infosys', sector: 'Technology', instrument: 'Equity', percentageOfHoldings: 8, marketCapitalization: 'Large Cap', createdBy: this.currentUserId || 'user', createdAt: Timestamp.now() },
      { name: 'ICICI Bank', sector: 'Financial', instrument: 'Equity', percentageOfHoldings: 7, marketCapitalization: 'Large Cap', createdBy: this.currentUserId || 'user', createdAt: Timestamp.now() }
    ];

    // Add all mock holdings
    mockHoldings.forEach(async (holding) => {
      try {
        await this.firestoreService.addDocument('holdings', holding);
      } catch (error) {
        console.error('Error importing holding:', error);
      }
    });

    // Reload holdings after import
    setTimeout(() => {
      this.loadHoldings();
    }, 1000);
  }

  trackByHoldingId(index: number, holding: Holding): string {
    return holding.id || holding.name || index.toString();
  }


  getUniqueSectors(): string[] {
    const sectors = this.holdings.map(holding => holding.sector);
    return [...new Set(sectors)];
  }

  // Mobile device detection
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

  showPortfolioReport() {
    // Check if device is mobile
    if (this.isMobileDevice()) {
      this.showMobilePdfRestriction = true;
      return;
    }
    
    this.modalOpened = false;
    this.screenshotDetected = false;
    this.showPdfViewer = true;
    // Delay security activation to allow modal animation to complete
    setTimeout(() => {
      this.modalOpened = true;
      this.enablePdfSecurity();
    }, 2000); // 2 second delay to prevent false positives
  }

  closePdfViewer() {
    this.disablePdfSecurity();
    this.modalOpened = false;
    this.screenshotDetected = false;
    this.showPdfViewer = false;
  }

  showMutualFundsPortfolioReport() {
    // Check if device is mobile
    if (this.isMobileDevice()) {
      this.showMobilePdfRestriction = true;
      return;
    }
    
    this.modalOpened = false;
    this.screenshotDetected = false;
    this.showMutualFundsPdfViewer = true;
    // Delay security activation to allow modal animation to complete
    setTimeout(() => {
      this.modalOpened = true;
      this.enablePdfSecurity();
    }, 2000); // 2 second delay to prevent false positives
  }

  closeMutualFundsPdfViewer() {
    this.disablePdfSecurity();
    this.modalOpened = false;
    this.screenshotDetected = false;
    this.showMutualFundsPdfViewer = false;
  }

  // PDF Security Methods
  enablePdfSecurity() {
    if (this.securityEnabled) {
      return;
    }
    this.securityEnabled = true;

    // Block keyboard shortcuts
    const keyboardHandler = (e: KeyboardEvent) => this.blockKeyboardShortcuts(e);
    document.addEventListener('keydown', keyboardHandler, true);
    document.addEventListener('keyup', keyboardHandler, true);
    this.securityEventListeners.push({ element: document, event: 'keydown', handler: keyboardHandler });
    this.securityEventListeners.push({ element: document, event: 'keyup', handler: keyboardHandler });

    // Block context menu
    const contextMenuHandler = (e: MouseEvent) => this.preventContextMenu(e);
    document.addEventListener('contextmenu', contextMenuHandler, true);
    this.securityEventListeners.push({ element: document, event: 'contextmenu', handler: contextMenuHandler });

    // Block text selection
    const selectStartHandler = (e: Event) => this.preventTextSelection(e);
    document.addEventListener('selectstart', selectStartHandler, true);
    document.addEventListener('dragstart', selectStartHandler, true);
    this.securityEventListeners.push({ element: document, event: 'selectstart', handler: selectStartHandler });
    this.securityEventListeners.push({ element: document, event: 'dragstart', handler: selectStartHandler });

    // Block print - Enhanced
    const printHandler = (e: Event) => this.preventPrint(e);
    window.addEventListener('beforeprint', printHandler);
    this.securityEventListeners.push({ element: window, event: 'beforeprint', handler: printHandler });
    
    // Override window.print
    this.originalPrint = window.print;
    window.print = () => {
      this.preventPrint(new Event('print'));
    };

    // Block copy/paste
    const copyHandler = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      return false;
    };
    document.addEventListener('copy', copyHandler, true);
    document.addEventListener('cut', copyHandler, true);
    document.addEventListener('paste', copyHandler, true);
    this.securityEventListeners.push({ element: document, event: 'copy', handler: copyHandler });
    this.securityEventListeners.push({ element: document, event: 'cut', handler: copyHandler });
    this.securityEventListeners.push({ element: document, event: 'paste', handler: copyHandler });

    // Disable selection API
    this.disableSelectionAPI();

    // Mobile-specific: Block long press
    const touchHandler = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    };
    document.addEventListener('touchstart', touchHandler, true);
    document.addEventListener('touchmove', touchHandler, true);
    this.securityEventListeners.push({ element: document, event: 'touchstart', handler: touchHandler });
    this.securityEventListeners.push({ element: document, event: 'touchmove', handler: touchHandler });

    // Start screenshot detection
    this.detectScreenshot();

    // Start devtools detection (with delay to prevent false positives)
    setTimeout(() => {
      if (this.modalOpened && this.securityEnabled) {
        this.detectDevTools();
      }
    }, 1000);
  }

  disablePdfSecurity() {
    if (!this.securityEnabled) {
      return;
    }
    this.securityEnabled = false;
    this.devToolsDetectionActive = false;

    // Remove all event listeners
    this.securityEventListeners.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler, true);
    });
    this.securityEventListeners = [];

    // Restore window.print
    if (this.originalPrint) {
      window.print = this.originalPrint;
      this.originalPrint = null;
    }

    // Restore selection API
    if (this.originalGetSelection) {
      window.getSelection = this.originalGetSelection;
      this.originalGetSelection = null;
    }

    // Stop devtools detection
    if (this.devToolsCheckInterval) {
      clearInterval(this.devToolsCheckInterval);
      this.devToolsCheckInterval = null;
    }

    // Stop screenshot detection
    if (this.screenshotCheckInterval) {
      clearInterval(this.screenshotCheckInterval);
      this.screenshotCheckInterval = null;
    }
  }

  blockKeyboardShortcuts(event: KeyboardEvent) {
    const key = event.key || event.keyCode;
    const ctrl = event.ctrlKey;
    const cmd = event.metaKey; // Mac Cmd key
    const shift = event.shiftKey;
    const alt = event.altKey;
    const option = event.altKey; // Mac Option key (same as alt)
    const modifier = ctrl || cmd; // Either Ctrl or Cmd

    // Block F12
    if (key === 'F12' || key === 123) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+Shift+I / Cmd+Option+I (DevTools)
    if ((ctrl && shift && (key === 'I' || key === 73)) || 
        (cmd && option && (key === 'I' || key === 73))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+Shift+J / Cmd+Option+J (Console)
    if ((ctrl && shift && (key === 'J' || key === 74)) || 
        (cmd && option && (key === 'J' || key === 74))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+Shift+C / Cmd+Option+C (Inspect)
    if ((ctrl && shift && (key === 'C' || key === 67)) || 
        (cmd && option && (key === 'C' || key === 67))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+P / Cmd+P (Print) - FIXED
    if ((ctrl && (key === 'P' || key === 80)) || 
        (cmd && (key === 'P' || key === 80))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+S / Cmd+S (Save)
    if ((ctrl && (key === 'S' || key === 83)) || 
        (cmd && (key === 'S' || key === 83))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+U / Cmd+U (View Source)
    if ((ctrl && (key === 'U' || key === 85)) || 
        (cmd && (key === 'U' || key === 85))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+Shift+Delete / Cmd+Shift+Delete
    if ((ctrl && shift && (key === 'Delete' || key === 46)) || 
        (cmd && shift && (key === 'Delete' || key === 46))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+W / Cmd+W (Close Tab)
    if ((ctrl && (key === 'W' || key === 87)) || 
        (cmd && (key === 'W' || key === 87))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Print Screen / Mac Screenshot shortcuts
    if (key === 'PrintScreen' || key === 44) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Mac screenshot shortcuts: Cmd+Shift+3, Cmd+Shift+4, Cmd+Shift+5
    if (cmd && shift && ((key === '3' || key === 51) || 
                         (key === '4' || key === 52) || 
                         (key === '5' || key === 53))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block F5 / Ctrl+R / Cmd+R (Refresh)
    if (key === 'F5' || key === 116 || 
        (ctrl && (key === 'R' || key === 82)) || 
        (cmd && (key === 'R' || key === 82))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Ctrl+Shift+P / Cmd+Shift+P (Command Palette)
    if ((ctrl && shift && (key === 'P' || key === 80)) || 
        (cmd && shift && (key === 'P' || key === 80))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Alt+F4 / Cmd+Q (Close window/Quit)
    if ((alt && (key === 'F4' || key === 115)) || 
        (cmd && (key === 'Q' || key === 81))) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+, (Preferences/Settings)
    if (cmd && (key === ',' || key === 188)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+H (Hide window)
    if (cmd && (key === 'H' || key === 72)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+M (Minimize window)
    if (cmd && (key === 'M' || key === 77)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+Option+I (Alternative DevTools shortcut)
    if (cmd && option && (key === 'I' || key === 73)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+Option+J (Alternative Console shortcut)
    if (cmd && option && (key === 'J' || key === 74)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+Option+C (Alternative Inspect shortcut)
    if (cmd && option && (key === 'C' || key === 67)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+Shift+N (New Incognito/Private window)
    if (cmd && shift && (key === 'N' || key === 78)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    // Block Cmd+Option+Escape (Force Quit)
    if (cmd && option && (key === 'Escape' || key === 'Esc' || key === 27)) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    return true;
  }

  preventContextMenu(event: MouseEvent) {
    // Allow close button to work
    const target = event.target as HTMLElement;
    if (target && (target.closest('ion-button') || target.closest('.close-button'))) {
      return true;
    }
    event.preventDefault();
    event.stopPropagation();
    return false;
  }

  preventTextSelection(event: Event) {
    // Allow close button to work
    const target = event.target as HTMLElement;
    if (target && (target.closest('ion-button') || target.closest('.close-button'))) {
      return true;
    }
    event.preventDefault();
    event.stopPropagation();
    return false;
  }

  preventPrint(event: Event) {
    event.preventDefault();
    event.stopPropagation();
    return false;
  }

  detectDevTools() {
    if (!this.modalOpened) {
      return;
    }

    this.devToolsDetectionActive = true;

    // Removed dimension check - not reliable on mobile/tablet/small screens
    // Dimension check causes false positives on different device sizes
    // Removed interval-based checks - they were causing false positives

    // Monitor console access - this is the primary detection method
    // It will close PDF if console methods are called excessively (indicating devtools usage)
    this.monitorConsoleAccess();
  }

  monitorConsoleAccess() {
    // Monitor console access - if console methods are called while PDF is open,
    // it's likely devtools are being used
    // Note: This is a softer approach - we monitor but don't immediately close
    // The keyboard shortcuts blocking (F12, Ctrl+Shift+I, etc.) is the primary protection
    const self = this;
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;
    const originalInfo = console.info;
    const originalDebug = console.debug;
    const originalDir = console.dir;
    const originalTable = console.table;

    // Track console usage - if console is used extensively while PDF is open, 
    // it might indicate devtools usage, but we won't close immediately
    // The keyboard shortcuts are the primary defense mechanism
    let consoleCallCount = 0;
    const maxConsoleCalls = 10; // Allow some console calls for debugging

    const checkAndClose = () => {
      if (!self.modalOpened || !self.securityEnabled) {
        return;
      }

      consoleCallCount++;
      
      // Only close if there are many console calls in quick succession
      // This indicates active devtools usage, not just normal app logging
      if (consoleCallCount > maxConsoleCalls) {
        if (self.showPdfViewer) {
          self.closePdfViewer();
        }
        if (self.showMutualFundsPdfViewer) {
          self.closeMutualFundsPdfViewer();
        }
        consoleCallCount = 0; // Reset counter
      }

      // Reset counter after a delay to allow normal logging
      setTimeout(() => {
        if (consoleCallCount > 0) {
          consoleCallCount = Math.max(0, consoleCallCount - 1);
        }
      }, 2000);
    };

    console.log = function(...args: any[]) {
      checkAndClose();
      return originalLog.apply(console, args as any);
    };

    console.error = function(...args: any[]) {
      checkAndClose();
      return originalError.apply(console, args as any);
    };

    console.warn = function(...args: any[]) {
      checkAndClose();
      return originalWarn.apply(console, args as any);
    };

    console.info = function(...args: any[]) {
      checkAndClose();
      return originalInfo.apply(console, args as any);
    };

    console.debug = function(...args: any[]) {
      checkAndClose();
      return originalDebug.apply(console, args as any);
    };

    console.dir = function(obj: any, options?: any) {
      checkAndClose();
      return originalDir.call(console, obj, options);
    };

    console.table = function(tabularData: any, properties?: readonly string[]) {
      checkAndClose();
      return originalTable.call(console, tabularData, properties as string[] | undefined);
    };
  }

  detectScreenshot() {
    if (this.screenshotCheckInterval) {
      clearInterval(this.screenshotCheckInterval);
    }

    let lastVisibilityState = document.visibilityState;
    let blurTimeout: any = null;
    let screenshotDetectionCount = 0;
    const requiredDetections = 2; // Require 2 consecutive detections

    // Monitor visibility changes - only trigger on actual screenshot attempts
    const visibilityHandler = () => {
      if (!this.modalOpened || !this.securityEnabled) {
        return;
      }

      const currentVisibility = document.visibilityState;
      const currentFocus = document.hasFocus();

      // Only show blank page if page becomes hidden AND loses focus AND was previously visible
      // This is more likely to be a screenshot than just a tab switch
      if (currentVisibility === 'hidden' && !currentFocus && lastVisibilityState === 'visible') {
        screenshotDetectionCount++;
        if (screenshotDetectionCount >= requiredDetections) {
          this.showBlankPage();
          screenshotDetectionCount = 0;
        }
      } else {
        screenshotDetectionCount = 0; // Reset counter
      }

      lastVisibilityState = currentVisibility;
    };

    // Monitor blur events - but only show blank page after a delay to avoid false positives
    const blurHandler = () => {
      if (!this.modalOpened || !this.securityEnabled) {
        return;
      }

      // Clear any existing timeout
      if (blurTimeout) {
        clearTimeout(blurTimeout);
      }

      // Only show blank page if focus is lost for more than 1 second
      // This prevents false positives from normal window interactions
      blurTimeout = setTimeout(() => {
        if (!document.hasFocus() && this.modalOpened && this.securityEnabled) {
          screenshotDetectionCount++;
          if (screenshotDetectionCount >= requiredDetections) {
            this.showBlankPage();
            screenshotDetectionCount = 0;
          }
        }
      }, 1000); // 1 second delay before considering it a screenshot
    };

    // Monitor focus events - reset detection count when focus returns
    const focusHandler = () => {
      if (!this.modalOpened || !this.securityEnabled) {
        return;
      }

      // Clear blur timeout if focus returns
      if (blurTimeout) {
        clearTimeout(blurTimeout);
        blurTimeout = null;
      }

      // Reset detection count when focus returns
      screenshotDetectionCount = 0;
    };

    document.addEventListener('visibilitychange', visibilityHandler);
    window.addEventListener('blur', blurHandler);
    window.addEventListener('focus', focusHandler);

    this.securityEventListeners.push({ element: document, event: 'visibilitychange', handler: visibilityHandler });
    this.securityEventListeners.push({ element: window, event: 'blur', handler: blurHandler });
    this.securityEventListeners.push({ element: window, event: 'focus', handler: focusHandler });

    // Remove periodic check - it was too aggressive
    // Screenshot detection will rely on visibility and blur events only
  }

  showBlankPage() {
    if (!this.modalOpened || !this.securityEnabled) {
      return;
    }

    this.screenshotDetected = true;
    console.warn('Screenshot detected. PDF access restricted.');
  }

  disableSelectionAPI() {
    this.originalGetSelection = window.getSelection;
    const self = this;
    
    window.getSelection = function() {
      const selection = self.originalGetSelection ? self.originalGetSelection() : null;
      if (selection) {
        selection.removeAllRanges();
      }
      return selection;
    };

    // Also override document.getSelection
    const originalDocGetSelection = document.getSelection;
    document.getSelection = function() {
      const selection = originalDocGetSelection ? originalDocGetSelection() : null;
      if (selection) {
        selection.removeAllRanges();
      }
      return selection;
    };
  }
}
