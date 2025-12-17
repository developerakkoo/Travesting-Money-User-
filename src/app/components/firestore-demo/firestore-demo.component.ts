import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { FirebaseFirestoreService } from '../../services/firebase-firestore.service';
import { firstValueFrom } from 'rxjs';

interface Note {
  id?: string;
  title: string;
  content: string;
  timestamp: Date;
}

@Component({
  selector: 'app-firestore-demo',
  standalone: true,
  imports: [CommonModule, IonicModule, FormsModule],
  template: `
    <ion-content class="ion-padding">
      <div class="firestore-container">
        <h2>Firestore Database Demo</h2>
        
        <!-- Add Note Form -->
        <div class="form-section">
          <h3>Add New Note</h3>
          <ion-item>
            <ion-label position="floating">Title</ion-label>
            <ion-input [(ngModel)]="newNote.title" placeholder="Enter note title"></ion-input>
          </ion-item>
          <ion-item>
            <ion-label position="floating">Content</ion-label>
            <ion-textarea [(ngModel)]="newNote.content" placeholder="Enter note content" rows="3"></ion-textarea>
          </ion-item>
          <ion-button expand="block" (click)="addNote()" [disabled]="isLoading">
            {{ isLoading ? 'Adding...' : 'Add Note' }}
          </ion-button>
        </div>

        <!-- Notes List -->
        <div class="notes-section">
          <h3>Notes ({{ notes.length }})</h3>
          <ion-button expand="block" (click)="loadNotes()" [disabled]="isLoading">
            {{ isLoading ? 'Loading...' : 'Refresh Notes' }}
          </ion-button>
          
          <div class="notes-list">
            <div class="note-item" *ngFor="let note of notes">
              <div class="note-header">
                <h4>{{ note.title }}</h4>
                <small>{{ note.timestamp | date:'short' }}</small>
              </div>
              <p>{{ note.content }}</p>
              <div class="note-actions">
                <ion-button size="small" color="danger" (click)="deleteNote(note.id!)">
                  Delete
                </ion-button>
              </div>
            </div>
          </div>
        </div>

        <!-- Status Messages -->
        <div class="status-message" *ngIf="statusMessage">
          <ion-text [color]="statusColor">{{ statusMessage }}</ion-text>
        </div>
      </div>
    </ion-content>
  `,
  styles: [`
    .firestore-container {
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }
    
    .form-section, .notes-section {
      margin-bottom: 30px;
      padding: 20px;
      border: 1px solid #ddd;
      border-radius: 8px;
    }
    
    .form-section h3, .notes-section h3 {
      margin-top: 0;
      color: #333;
    }
    
    ion-item {
      margin-bottom: 15px;
    }
    
    ion-button {
      margin-top: 15px;
    }
    
    .notes-list {
      margin-top: 20px;
    }
    
    .note-item {
      background: #f9f9f9;
      padding: 15px;
      margin-bottom: 15px;
      border-radius: 8px;
      border-left: 4px solid #3880ff;
    }
    
    .note-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    
    .note-header h4 {
      margin: 0;
      color: #333;
    }
    
    .note-header small {
      color: #666;
    }
    
    .note-actions {
      margin-top: 10px;
    }
    
    .status-message {
      margin-top: 20px;
      padding: 10px;
      border-radius: 4px;
      text-align: center;
    }
  `]
})
export class FirestoreDemoComponent implements OnInit {
  notes: Note[] = [];
  newNote: Note = {
    title: '',
    content: '',
    timestamp: new Date()
  };
  isLoading: boolean = false;
  statusMessage: string = '';
  statusColor: string = 'primary';

  constructor(private firestoreService: FirebaseFirestoreService) {}

  ngOnInit() {
    this.loadNotes();
  }

  async addNote() {
    if (!this.newNote.title || !this.newNote.content) {
      this.showStatus('Please enter both title and content', 'danger');
      return;
    }

    this.isLoading = true;
    try {
      const noteData = {
        ...this.newNote,
        timestamp: new Date()
      };
      
      await this.firestoreService.addDocument('notes', noteData);
      this.showStatus('Note added successfully!', 'success');
      this.newNote = { title: '', content: '', timestamp: new Date() };
      this.loadNotes(); // Refresh the list
    } catch (error: any) {
      this.showStatus(`Failed to add note: ${error.message}`, 'danger');
    } finally {
      this.isLoading = false;
    }
  }

  async loadNotes() {
    try {
      this.isLoading = true;
      const notesData = await firstValueFrom(this.firestoreService.getCollection<Note>('notes'));
      this.notes = notesData || [];
      console.log('Notes loaded:', this.notes);
    } catch (error) {
      console.error('Error loading notes:', error);
      this.errorMessage = 'Failed to load notes';
    } finally {
      this.isLoading = false;
    }
  }

  async deleteNote(noteId: string) {
    try {
      await this.firestoreService.deleteDocument('notes', noteId);
      this.showStatus('Note deleted successfully!', 'success');
      this.loadNotes(); // Refresh the list
    } catch (error: any) {
      this.showStatus(`Failed to delete note: ${error.message}`, 'danger');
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
