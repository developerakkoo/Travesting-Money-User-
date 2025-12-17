import { Injectable } from '@angular/core';
import { ref as storageRef, uploadBytes as firebaseUploadBytes, getDownloadURL as firebaseGetDownloadURL, deleteObject as firebaseDeleteObject } from 'firebase/storage';
import { Observable, from } from 'rxjs';
import { storage, storageUnauth } from '../firebase.config';

export interface StorageUrls {
  viewUrl: string;
  downloadUrl: string;
}

@Injectable({
  providedIn: 'root'
})
export class FirebaseStorageService {

  constructor() { }

}