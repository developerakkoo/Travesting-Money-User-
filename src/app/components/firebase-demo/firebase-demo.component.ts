import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { AuthComponent } from '../auth/auth.component';
import { FirestoreDemoComponent } from '../firestore-demo/firestore-demo.component';

@Component({
  selector: 'app-firebase-demo',
  standalone: true,
  imports: [CommonModule, IonicModule, AuthComponent, FirestoreDemoComponent],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Firebase Integration Demo</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content class="ion-padding">
      <div class="demo-container">
        <ion-card>
          <ion-card-header>
            <ion-card-title>🚀 Firebase Integration Complete!</ion-card-title>
            <ion-card-subtitle>Your Ionic app is now connected to Firebase</ion-card-subtitle>
          </ion-card-header>
          <ion-card-content>
            <p>This demo showcases the following Firebase features:</p>
            <ul>
              <li>✅ Authentication (Email/Password)</li>
              <li>✅ Firestore Database</li>
              <li>✅ Real-time data synchronization</li>
              <li>✅ File Storage (ready to use)</li>
              <li>✅ Analytics (ready to use)</li>
            </ul>
          </ion-card-content>
        </ion-card>

        <ion-tabs>
          <ion-tab tab="auth">
            <ion-header>
              <ion-toolbar>
                <ion-title>Authentication</ion-title>
              </ion-toolbar>
            </ion-header>
            <ion-content>
              <app-auth></app-auth>
            </ion-content>
          </ion-tab>

          <ion-tab tab="firestore">
            <ion-header>
              <ion-toolbar>
                <ion-title>Firestore Database</ion-title>
              </ion-toolbar>
            </ion-header>
            <ion-content>
              <app-firestore-demo></app-firestore-demo>
            </ion-content>
          </ion-tab>
        </ion-tabs>
      </div>
    </ion-content>
  `,
  styles: [`
    .demo-container {
      max-width: 800px;
      margin: 0 auto;
    }
    
    ion-card {
      margin-bottom: 20px;
    }
    
    ul {
      padding-left: 20px;
    }
    
    li {
      margin-bottom: 8px;
    }
  `]
})
export class FirebaseDemoComponent {}
