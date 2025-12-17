import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { FirebaseAuthService } from '../../services/firebase-auth.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule],
  template: `
    <ion-content class="ion-padding">
      <div class="auth-container">
        <h2>Firebase Authentication</h2>
        
        <!-- Login Form -->
        <div class="auth-section">
          <h3>Login</h3>
          <ion-item>
            <ion-label position="floating">Email</ion-label>
            <ion-input type="email" [(ngModel)]="loginEmail" placeholder="Enter email"></ion-input>
          </ion-item>
          <ion-item>
            <ion-label position="floating">Password</ion-label>
            <ion-input type="password" [(ngModel)]="loginPassword" placeholder="Enter password"></ion-input>
          </ion-item>
          <ion-button expand="block" (click)="login()" [disabled]="isLoading">
            {{ isLoading ? 'Logging in...' : 'Login' }}
          </ion-button>
        </div>

        <!-- Sign Up Form -->
        <div class="auth-section">
          <h3>Sign Up</h3>
          <ion-item>
            <ion-label position="floating">Email</ion-label>
            <ion-input type="email" [(ngModel)]="signupEmail" placeholder="Enter email"></ion-input>
          </ion-item>
          <ion-item>
            <ion-label position="floating">Password</ion-label>
            <ion-input type="password" [(ngModel)]="signupPassword" placeholder="Enter password"></ion-input>
          </ion-item>
          <ion-button expand="block" (click)="signup()" [disabled]="isLoading">
            {{ isLoading ? 'Signing up...' : 'Sign Up' }}
          </ion-button>
        </div>

        <!-- User Info -->
        <div class="auth-section" *ngIf="currentUser">
          <h3>Current User</h3>
          <p><strong>Email:</strong> {{ currentUser.email }}</p>
          <p><strong>UID:</strong> {{ currentUser.uid }}</p>
          <ion-button expand="block" color="danger" (click)="logout()">
            Logout
          </ion-button>
        </div>

        <!-- Status Messages -->
        <div class="status-message" *ngIf="statusMessage">
          <ion-text [color]="statusColor">{{ statusMessage }}</ion-text>
        </div>
      </div>
    </ion-content>
  `,
  styles: [`
    .auth-container {
      max-width: 400px;
      margin: 0 auto;
      padding: 20px;
    }
    
    .auth-section {
      margin-bottom: 30px;
      padding: 20px;
      border: 1px solid #ddd;
      border-radius: 8px;
    }
    
    .auth-section h3 {
      margin-top: 0;
      color: #333;
    }
    
    ion-item {
      margin-bottom: 15px;
    }
    
    ion-button {
      margin-top: 15px;
    }
    
    .status-message {
      margin-top: 20px;
      padding: 10px;
      border-radius: 4px;
      text-align: center;
    }
  `]
})
export class AuthComponent {
  loginEmail: string = '';
  loginPassword: string = '';
  signupEmail: string = '';
  signupPassword: string = '';
  isLoading: boolean = false;
  currentUser: any = null;
  statusMessage: string = '';
  statusColor: string = 'primary';

  constructor(private authService: FirebaseAuthService) {
    // Subscribe to auth state changes
    this.authService.currentUser$.subscribe(user => {
      this.currentUser = user;
    });
  }

  async login() {
    if (!this.loginEmail || !this.loginPassword) {
      this.showStatus('Please enter both email and password', 'danger');
      return;
    }

    this.isLoading = true;
    try {
      await this.authService.signIn(this.loginEmail, this.loginPassword);
      this.showStatus('Login successful!', 'success');
      this.loginEmail = '';
      this.loginPassword = '';
    } catch (error: any) {
      this.showStatus(`Login failed: ${error.message}`, 'danger');
    } finally {
      this.isLoading = false;
    }
  }

  async signup() {
    if (!this.signupEmail || !this.signupPassword) {
      this.showStatus('Please enter both email and password', 'danger');
      return;
    }

    this.isLoading = true;
    try {
      await this.authService.signUp(this.signupEmail, this.signupPassword);
      this.showStatus('Sign up successful!', 'success');
      this.signupEmail = '';
      this.signupPassword = '';
    } catch (error: any) {
      this.showStatus(`Sign up failed: ${error.message}`, 'danger');
    } finally {
      this.isLoading = false;
    }
  }

  async logout() {
    try {
      await this.authService.signOut();
      this.showStatus('Logout successful!', 'success');
    } catch (error: any) {
      this.showStatus(`Logout failed: ${error.message}`, 'danger');
    }
  }

  private showStatus(message: string, color: string) {
    this.statusMessage = message;
    this.statusColor = color;
    setTimeout(() => {
      this.statusMessage = '';
    }, 5000);
  }
}
