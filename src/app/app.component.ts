import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { FirebaseAuthService } from './services/firebase-auth.service';
import { AlertController } from '@ionic/angular';
import { UserSessionService } from './services/user-session.service';
import { SubscriptionService, Service } from './services/subscription.service';
import { UserManagementService, UserProfile } from './services/user-management.service';
import { NotificationService } from './services/notification';
import { Observable, of, combineLatest } from 'rxjs';
import { map } from 'rxjs/operators';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit, OnDestroy {
  public appPages = [
    { title: 'Dashboard', url: '/dash', icon: 'home', color: 'primary' },
    { title: 'Services', url: '/services', icon: 'briefcase', color: 'success' },
    { title: 'My Profile', url: '/profile', icon: 'person', color: 'warning' },
    { title: 'Past History', url: '/past-history', icon: 'time', color: 'tertiary' },
  ];

  // Subscription-based menu items
  public subscriptionPages: any[] = [
    { 
      title: 'Wealth Builder Portfolios', 
      url: '/wealth-builder', 
      icon: 'pie-chart', 
      color: 'success',
      serviceId: 'wealth-builder',
      isLocked: true
    },
    { 
      title: 'Swing Trade Ideas', 
      url: '/swing-trade', 
      icon: 'trending-up', 
      color: 'warning',
      serviceId: 'swing-trade',
      isLocked: true
    },
    { 
      title: 'Travesting Exclusive', 
      url: '/travesting-exclusive', 
      icon: 'star', 
      color: 'danger',
      serviceId: 'travesting-exclusive',
      isLocked: true
    }
  ];

  userProfile$: Observable<UserProfile | null> = of(null);
  userSubscriptions$: Observable<Service[]> = of([]);
  currentUserId: string | null = null;

  public quickActions = [
    { title: 'Quick Trade', icon: 'flash', color: 'success', action: 'trade' },
    { title: 'Market Watch', icon: 'eye', color: 'primary', action: 'watch' },
    { title: 'News & Updates', icon: 'newspaper', color: 'warning', action: 'news' },
  ];

  public labels = ['Favorites', 'Watchlist', 'Alerts', 'Reports', 'Documents'];

  constructor(
    private router: Router,
    private authService: FirebaseAuthService,
    private alertController: AlertController,
    private userSessionService: UserSessionService,
    private subscriptionService: SubscriptionService,
    private userManagementService: UserManagementService,
    private notificationService: NotificationService,
    private cdr: ChangeDetectorRef
  ) {
    this.initializeApp();
  }

  async initializeApp() {
    try {
      // Wait for storage to be initialized
      await this.userSessionService.waitForInitialization();
      
      // Check if user is authenticated in Firebase
      const firebaseUser = this.authService.getCurrentUser();
      console.log('AppComponent: Firebase user check:', firebaseUser?.uid);
      
      if (firebaseUser) {
        // Initialize user session
        await this.userSessionService.initializeUserSession();
        console.log('AppComponent: App initialized with user session');
        
        // Load user data after session is initialized
        this.loadUserData();
        
        // Start notification monitoring for stock recommendations
        console.log('AppComponent: Starting notification monitoring...');
        await this.notificationService.startMonitoring();
        console.log('AppComponent: Notification monitoring started successfully');
        
        // Expose notification service to window for testing (development only)
        if (typeof window !== 'undefined') {
          (window as any).notificationService = this.notificationService;
          console.log('AppComponent: NotificationService exposed to window.notificationService for testing');
          console.log('AppComponent: Test commands:');
          console.log('  - window.notificationService.showTestNotification() - Show a test notification');
          console.log('  - window.notificationService.resetToSeeOldNotifications() - Reset to see existing recommendations');
        }
      } else {
        console.log('AppComponent: No Firebase user found, skipping session initialization');
      }
    } catch (error) {
      console.error('AppComponent: Error during app initialization:', error);
    }
  }

  ngOnInit() {
    // User data will be loaded in initializeApp after session is ready
    
    // Subscribe to user session changes to reload data
    this.userSessionService.userData$.subscribe(userData => {
      console.log('AppComponent: User session data changed:', userData);
      if (userData && userData.uid !== this.currentUserId) {
        this.currentUserId = userData.uid;
        console.log('AppComponent: Updated user ID from session:', this.currentUserId);
        this.loadUserData();
      }
    });

    // Subscribe to subscription changes to update menu in real-time
    this.subscriptionService.subscriptionChanges$.subscribe(updated => {
      if (updated && this.currentUserId) {
        console.log('AppComponent: Subscription changed, reloading user data...');
        this.loadUserData();
      }
    });
  }

  ngOnDestroy() {
    // Stop notification monitoring
    this.notificationService.stopMonitoring();
  }

  private loadUserData() {
    // Get current user ID
    this.currentUserId = this.userSessionService.currentUserId;
    
    console.log('AppComponent: Loading user data for user ID:', this.currentUserId);
    
    if (this.currentUserId) {
      // Load user profile
      this.userProfile$ = this.userManagementService.getUserProfile(this.currentUserId);
      
      // Load user subscriptions
      this.userSubscriptions$ = this.subscriptionService.getUserSubscriptions(this.currentUserId).pipe(
        map(subscription => {
          console.log('AppComponent: User subscriptions loaded:', subscription);
          const services = subscription ? subscription.services : [];
          console.log('AppComponent: Services array:', services);
          return services;
        })
      );

      // Update subscription page lock status
      this.updateSubscriptionPageStatus();
    } else {
      console.log('AppComponent: No current user ID found');
    }
  }

  private updateSubscriptionPageStatus() {
    this.userSubscriptions$.subscribe(subscriptions => {
      console.log('AppComponent: Updating subscription page status with subscriptions:', subscriptions);
      console.log('AppComponent: Subscription pages before update:', this.subscriptionPages.map(p => ({ title: p.title, isLocked: p.isLocked })));
      
      this.subscriptionPages.forEach(page => {
        const hasSubscription = subscriptions.some(sub => sub.id === page.serviceId && sub.isPurchased);
        const oldLocked = page.isLocked;
        page.isLocked = !hasSubscription;
        
        console.log(`AppComponent: ${page.title} - hasSubscription: ${hasSubscription}, isLocked: ${oldLocked} -> ${page.isLocked}`);
      });
      
      console.log('AppComponent: Subscription pages after update:', this.subscriptionPages.map(p => ({ title: p.title, isLocked: p.isLocked })));
      
      // Force change detection to update the UI
      this.cdr.detectChanges();
    });
  }

  // Check if user has specific subscription
  hasSubscription(serviceId: string): Observable<boolean> {
    return this.userSubscriptions$.pipe(
      map(subscriptions => subscriptions.some(sub => sub.id === serviceId && sub.isPurchased))
    );
  }

  // Handle subscription page click
  onSubscriptionPageClick(page: any) {
    if (page.isLocked) {
      // Navigate to services page to purchase subscription
      this.router.navigate(['/services']);
    } else {
      // Navigate to the page
      this.router.navigate([page.url]);
    }
  }

  onQuickAction(action: string) {
    console.log('Quick action:', action);
    // Handle quick actions here
  }

  async onLogout() {
    const alert = await this.alertController.create({
      header: 'Confirm Logout',
      message: 'Are you sure you want to logout from your account?',
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel',
          cssClass: 'secondary'
        },
        {
          text: 'Logout',
          role: 'destructive',
          handler: async () => {
            try {
              // Stop notification monitoring
              this.notificationService.stopMonitoring();
              
              // Clear user session data
              await this.userSessionService.clearUserData();
              
              // Sign out from Firebase
              await this.authService.signOut();
              
              // Navigate to login page
              this.router.navigate(['/login']);
              
              console.log('AppComponent: User logged out successfully');
            } catch (error) {
              console.error('AppComponent: Error during logout:', error);
            }
          }
        }
      ]
    });

    await alert.present();
  }
}
