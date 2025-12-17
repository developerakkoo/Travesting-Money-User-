# Stock Recommendation Notification System

## Overview
A real-time notification system that alerts users across all pages when new stock recommendations are available.

## Features
- ✅ **Real-time Monitoring**: Continuously monitors Firestore for new stock recommendations
- ✅ **Cross-Page Notifications**: Works on all pages while user is logged in
- ✅ **Persistent Tracking**: Uses local storage to remember last seen recommendation
- ✅ **Beautiful Toast Notifications**: Shows styled toast notifications with stock details
- ✅ **Action-based Colors**: Different colors for BUY (green), SELL (red), HOLD (yellow)
- ✅ **Quick Actions**: "View" button to navigate to dashboard, "Dismiss" to close

## Notification Details
Each notification displays:
- 🔔 **Header**: "New Stock Recommendation"
- **Stock Name and Symbol**: e.g., "Reliance Industries (RELIANCE)"
- **Action**: BUY 📈, SELL 📉, or HOLD ⏸️
- **Date and Time**: When the recommendation was posted
- **Duration**: 8 seconds (auto-dismiss)
- **Position**: Top of screen

## How It Works

### 1. Initialization
When a user logs in, the notification service:
- Initializes local storage
- Loads the last seen recommendation timestamp
- Starts monitoring stock recommendations from Firestore

### 2. Monitoring
The service continuously listens to the `stockRecommendations` Firestore collection:
```typescript
this.stockRecommendationsService.getStockRecommendations()
  .subscribe((recommendations) => {
    // Check for new recommendations
  });
```

### 3. Detecting New Recommendations
- Compares recommendation timestamps with the last seen timestamp
- Filters out recommendations already seen
- Shows notifications for new recommendations only

### 4. Notification Display
When a new recommendation is detected:
- A toast notification appears at the top of the screen
- Color-coded based on action type (BUY/SELL/HOLD)
- Includes all relevant stock details
- Provides quick action buttons

### 5. Cleanup
When a user logs out:
- Stops monitoring
- Clears notification subscriptions
- Maintains last seen timestamp for next login

## Files Modified/Created

### New Files
1. **`src/app/services/notification.ts`**
   - Main notification service
   - Handles monitoring and toast display

### Modified Files
1. **`src/app/app.component.ts`**
   - Starts notification monitoring on login
   - Stops monitoring on logout

2. **`src/global.scss`**
   - Custom toast notification styling
   - Color-coded styles for different actions

## Testing the Notification System

### Method 1: Add Test Data (Recommended)
1. Go to Firebase Console → Firestore Database
2. Navigate to `stockRecommendations` collection
3. Add a new document with:
   ```javascript
   {
     stockName: "Test Stock",
     stockSymbol: "TEST",
     recommendation: "BUY",
     currentPrice: 1000,
     targetPrice: 1200,
     reason: "Test recommendation",
     createdAt: new Date(), // Current timestamp
     createdBy: "Test Admin",
     userId: "test-user"
   }
   ```
4. The notification should appear immediately

### Method 2: Reset Last Seen Timestamp
To test with existing recommendations:
1. Open browser console
2. Run in console:
   ```javascript
   // This will mark all current recommendations as "unseen"
   localStorage.removeItem('lastSeenRecommendationTimestamp');
   ```
3. Refresh the page
4. All recent recommendations will trigger notifications

### Method 3: Use Admin Panel
If you have an admin panel:
1. Create a new stock recommendation through the admin interface
2. The notification will appear for all logged-in users

## Notification Appearance

### BUY Recommendation (Green)
```
🔔 New Stock Recommendation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Reliance Industries (RELIANCE)
📈 BUY
Dec 9, 2024, 10:30 AM

[View] [Dismiss]
```

### SELL Recommendation (Red)
```
🔔 New Stock Recommendation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Tata Motors (TATAMOTORS)
📉 SELL
Dec 9, 2024, 11:45 AM

[View] [Dismiss]
```

### HOLD Recommendation (Yellow)
```
🔔 New Stock Recommendation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HDFC Bank (HDFCBANK)
⏸️ HOLD
Dec 9, 2024, 02:15 PM

[View] [Dismiss]
```

## Configuration

### Notification Duration
To change how long notifications stay visible, edit `notification.ts`:
```typescript
duration: 8000, // Change to desired milliseconds
```

### Notification Position
To change position, edit `notification.ts`:
```typescript
position: 'top', // Options: 'top', 'bottom', 'middle'
```

### Color Themes
To customize colors, edit `src/global.scss`:
```scss
.stock-notification-toast.toast-success {
  // BUY notification styles
}
```

## Troubleshooting

### Notifications Not Appearing
1. **Check if user is logged in**: Notifications only work for authenticated users
2. **Check console**: Look for "NotificationService" logs
3. **Verify Firestore connection**: Ensure recommendations are being fetched
4. **Check timestamp**: Notifications only show for NEW recommendations

### Multiple Notifications for Same Stock
- This is expected if multiple recommendations are created
- The service shows one notification per recommendation

### Notifications Not Stopping
- Check if `stopMonitoring()` is called on logout
- Verify subscription cleanup in ngOnDestroy

## Technical Details

### Storage Key
```typescript
private LAST_SEEN_KEY = 'lastSeenRecommendationTimestamp';
```

### Dependencies
- `@ionic/angular` (ToastController)
- `@ionic/storage-angular` (Local storage)
- `@angular/fire/firestore` (Real-time data)
- RxJS (Observables and subscriptions)

## Future Enhancements
- [ ] Push notifications for mobile apps
- [ ] Sound alerts for notifications
- [ ] Notification history/inbox
- [ ] User preferences for notification types
- [ ] Notification badges/counters
- [ ] Email notifications
- [ ] SMS notifications

