import { Injectable } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { StockRecommendationsService, StockRecommendation } from './stock-recommendations.service';
import { Subscription } from 'rxjs';
import { Storage } from '@ionic/storage-angular';

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private recommendationsSubscription?: Subscription;
  private lastSeenTimestamp: Date | null = null;
  private isInitialized = false;
  private storageInitialized = false;
  private storage: Storage | null = null;
  private LAST_SEEN_KEY = 'lastSeenRecommendationTimestamp';
  private hasPerformedInitialSync = false;

  constructor(
    private toastController: ToastController,
    private stockRecommendationsService: StockRecommendationsService,
    private storageService: Storage
  ) {
    console.log('NotificationService: Constructor called');
  }

  private async initStorage() {
    if (this.storageInitialized) {
      console.log('NotificationService: Storage already initialized');
      return;
    }

    try {
      console.log('NotificationService: Initializing storage...');
      // Initialize storage
      this.storage = await this.storageService.create();
      
      // Load the last seen timestamp from storage
      const storedTimestamp = await this.storage?.get(this.LAST_SEEN_KEY);
      if (storedTimestamp) {
        this.lastSeenTimestamp = new Date(storedTimestamp);
        this.hasPerformedInitialSync = true;
        console.log('NotificationService: Loaded last seen timestamp:', this.lastSeenTimestamp);
      } else {
        this.lastSeenTimestamp = null;
        this.hasPerformedInitialSync = false;
        console.log('NotificationService: No stored timestamp found. Will perform initial sync.');
      }
      
      this.storageInitialized = true;
      console.log('NotificationService: Storage initialized successfully');
    } catch (error) {
      console.error('NotificationService: Error initializing storage:', error);
    }
  }

  private async saveLastSeenTimestamp() {
    if (this.storage && this.lastSeenTimestamp) {
      await this.storage.set(this.LAST_SEEN_KEY, this.lastSeenTimestamp.toISOString());
      console.log('NotificationService: Saved last seen timestamp:', this.lastSeenTimestamp);
    }
  }

  /**
   * Start monitoring for new stock recommendations
   */
  async startMonitoring() {
    if (this.isInitialized) {
      console.log('NotificationService: Already monitoring');
      return;
    }

    console.log('NotificationService: Starting to monitor stock recommendations...');

    // Ensure storage is initialized first
    await this.initStorage();

    this.isInitialized = true;

    try {
      // Subscribe to stock recommendations
      console.log('NotificationService: Subscribing to stock recommendations...');
      this.recommendationsSubscription = this.stockRecommendationsService
        .getStockRecommendations()
        .subscribe({
          next: async (recommendations) => {
            console.log('NotificationService: Received recommendations:', recommendations.length);
            await this.checkForNewRecommendations(recommendations);
          },
          error: (error) => {
            console.error('NotificationService: Error receiving recommendations:', error);
          }
        });
      
      console.log('NotificationService: Monitoring started successfully');
    } catch (error) {
      console.error('NotificationService: Error starting monitoring:', error);
    }
  }

  /**
   * Stop monitoring for new stock recommendations
   */
  stopMonitoring() {
    console.log('NotificationService: Stopping monitoring');
    this.isInitialized = false;
    
    if (this.recommendationsSubscription) {
      this.recommendationsSubscription.unsubscribe();
      this.recommendationsSubscription = undefined;
    }
  }

  /**
   * Check for new recommendations and show notifications
   */
  private async checkForNewRecommendations(recommendations: StockRecommendation[]) {
    console.log('NotificationService: Checking for new recommendations...');
    console.log('NotificationService: Total recommendations:', recommendations.length);
    console.log('NotificationService: Last seen timestamp:', this.lastSeenTimestamp);

    if (recommendations.length === 0) {
      console.log('NotificationService: No recommendations to check');
      return;
    }

    // Filter out stocks marked for deletion
    const activeRecommendations = recommendations.filter(rec => !rec.isMarkedForDeletion);
    console.log('NotificationService: Active recommendations (excluding deleted):', activeRecommendations.length);

    if (!this.hasPerformedInitialSync) {
      console.log('NotificationService: Performing initial sync, not showing notifications for existing recommendations');
      if (activeRecommendations.length > 0) {
        const latestTimestamp = new Date(
          Math.max(...activeRecommendations.map(r => r.createdAt.toDate().getTime()))
        );
        this.lastSeenTimestamp = latestTimestamp;
        await this.saveLastSeenTimestamp();
        console.log('NotificationService: Initial sync set last seen timestamp to:', latestTimestamp);
      } else {
        this.lastSeenTimestamp = null;
      }
      this.hasPerformedInitialSync = true;
      return;
    }

    let newRecommendations: StockRecommendation[];

    if (!this.lastSeenTimestamp) {
      console.log('NotificationService: No last seen timestamp (first recommendations), treating all as new');
      newRecommendations = [...activeRecommendations];
    } else {
      newRecommendations = activeRecommendations.filter(rec => {
        const recDate = rec.createdAt.toDate();
        const isNew = recDate > this.lastSeenTimestamp!;
        console.log(`NotificationService: ${rec.stockName} - Created: ${recDate.toISOString()}, Is New: ${isNew}`);
        return isNew;
      });
    }

    console.log('NotificationService: Found new recommendations:', newRecommendations.length);

    if (newRecommendations.length > 0) {
      console.log('NotificationService: Showing notifications for new recommendations');
      
      // Show notification for each new recommendation
      for (const rec of newRecommendations) {
        console.log('NotificationService: Showing notification for:', rec.stockName);
        await this.showNotification(rec);
      }

      // Update the last seen timestamp to the most recent recommendation
      const latestTimestamp = new Date(
        Math.max(...newRecommendations.map(r => r.createdAt.toDate().getTime()))
      );
      console.log('NotificationService: Updating last seen timestamp to:', latestTimestamp);
      this.lastSeenTimestamp = latestTimestamp;
      await this.saveLastSeenTimestamp();
    } else {
      console.log('NotificationService: No new recommendations to show');
    }
  }

  /**
   * Show a toast notification for a new stock recommendation
   */
  private async showNotification(recommendation: StockRecommendation) {
    try {
      console.log('NotificationService: Creating toast notification for:', recommendation.stockName);
      const formattedDate = this.formatDateTime(recommendation.createdAt.toDate());
      const actionLabel = `${this.getActionIcon(recommendation.recommendation)} ${recommendation.recommendation}`;
      const message = `${recommendation.stockName} (${recommendation.stockSymbol})
${actionLabel} • ${formattedDate}`;
      
      const toast = await this.toastController.create({
        header: '🔔 New Stock Recommendation',
        message,
        duration: 8000,
        position: 'top',
        color: this.getToastColor(recommendation.recommendation),
        buttons: [
          {
            text: 'View',
            handler: () => {
              console.log('NotificationService: View button clicked');
              // Navigate to dashboard
              window.location.href = '/dash';
            }
          },
          {
            text: 'Dismiss',
            role: 'cancel',
            handler: () => {
              console.log('NotificationService: Notification dismissed');
            }
          }
        ],
        cssClass: 'stock-notification-toast'
      });

      await toast.present();
      console.log('NotificationService: Toast notification presented successfully');
    } catch (error) {
      console.error('NotificationService: Error showing notification:', error);
    }
  }

  /**
   * Format date and time for notification
   */
  private formatDateTime(date: Date): string {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  /**
   * Get color for the action
   */
  private getActionColor(action: string): string {
    switch (action?.toUpperCase()) {
      case 'BUY': return '#2dd36f'; // success green
      case 'SELL': return '#eb445a'; // danger red
      case 'HOLD': return '#ffc409'; // warning yellow
      default: return '#92949c'; // medium gray
    }
  }

  /**
   * Get icon for the action
   */
  private getActionIcon(action: string): string {
    switch (action?.toUpperCase()) {
      case 'BUY': return '📈';
      case 'SELL': return '📉';
      case 'HOLD': return '⏸️';
      default: return '❓';
    }
  }

  /**
   * Get toast color based on recommendation type
   */
  private getToastColor(action: string): string {
    switch (action?.toUpperCase()) {
      case 'BUY': return 'success';
      case 'SELL': return 'danger';
      case 'HOLD': return 'warning';
      default: return 'medium';
    }
  }

  /**
   * Reset the last seen timestamp (useful for testing)
   */
  async resetLastSeen() {
    this.lastSeenTimestamp = new Date();
    await this.saveLastSeenTimestamp();
    console.log('NotificationService: Reset last seen timestamp');
  }

  /**
   * Show a test notification (for debugging)
   */
  async showTestNotification() {
    console.log('NotificationService: Showing test notification');
    const testRecommendation: StockRecommendation = {
      id: 'test-123',
      stockName: 'Test Stock Inc.',
      stockSymbol: 'TEST',
      recommendation: 'BUY',
      currentPrice: 1000,
      targetPrice: 1200,
      reason: 'This is a test notification',
      createdAt: { toDate: () => new Date() } as any,
      createdBy: 'Test Admin',
      userId: 'test-user'
    };
    
    await this.showNotification(testRecommendation);
  }

  /**
   * Reset to see old notifications (for testing)
   */
  async resetToSeeOldNotifications() {
    console.log('NotificationService: Resetting to see old notifications');
    // Set last seen timestamp to 7 days ago
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    this.lastSeenTimestamp = sevenDaysAgo;
    await this.saveLastSeenTimestamp();
    console.log('NotificationService: Last seen timestamp set to:', this.lastSeenTimestamp);
  }
}
