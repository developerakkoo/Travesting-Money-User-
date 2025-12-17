# Backend API Endpoint for Agreement Upload to Firebase Storage

## Overview

Create a Node.js Express backend API endpoint that handles agreement PDF uploads to Firebase Storage using Firebase Admin SDK. This bypasses Firebase Storage security rules and provides better control over file uploads.

## Why This Solution?

- **Bypasses Security Rules**: Firebase Admin SDK has full access to Storage, bypassing security rules
- **Better Security**: Server-side validation and processing
- **Centralized Control**: All uploads go through one endpoint
- **Error Handling**: Better error handling and logging on the server
- **File Validation**: Server-side validation of file type, size, etc.

---

## Prerequisites

1. **Node.js** (v14 or higher)
2. **Express.js** framework
3. **Firebase Admin SDK** for Node.js
4. **Multer** (for handling file uploads)
5. **Firebase Service Account Key** (JSON file from Firebase Console)

---

## Step 1: Install Required Dependencies

```bash
npm install express firebase-admin multer cors dotenv
npm install --save-dev @types/express @types/multer @types/cors
```

---

## Step 2: Firebase Service Account Setup

1. Go to Firebase Console → Project Settings → Service Accounts
2. Click "Generate New Private Key"
3. Download the JSON file (e.g., `firebase-service-account.json`)
4. **IMPORTANT**: Add this file to `.gitignore` - never commit it to version control
5. Store the file securely on your server

---

## Step 3: Environment Variables

Create a `.env` file in your backend project root:

```env
# Firebase Configuration
FIREBASE_PROJECT_ID=travestingmoney-5d9f9
FIREBASE_STORAGE_BUCKET=travestingmoney-5d9f9.firebasestorage.app
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json

# Server Configuration
PORT=3000
NODE_ENV=development

# CORS Configuration (for your frontend)
FRONTEND_URL=http://localhost:8100

# Optional: File Upload Limits
MAX_FILE_SIZE_MB=10
ALLOWED_FILE_TYPES=application/pdf
```

---

## Step 4: Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── firebase-admin.js       # Firebase Admin initialization
│   ├── controllers/
│   │   └── agreement.controller.js # Upload controller
│   ├── middleware/
│   │   ├── upload.middleware.js    # Multer configuration
│   │   └── error.middleware.js     # Error handling
│   ├── routes/
│   │   └── agreement.routes.js     # API routes
│   ├── utils/
│   │   └── validation.js           # Validation utilities
│   └── app.js                      # Express app setup
├── firebase-service-account.json  # Firebase service account (gitignored)
├── .env                           # Environment variables (gitignored)
├── .gitignore
└── package.json
```

---

## Step 5: Firebase Admin Initialization

**File: `src/config/firebase-admin.js`**

```javascript
const admin = require('firebase-admin');
const path = require('path');
require('dotenv').config();

// Initialize Firebase Admin SDK
let serviceAccount;
try {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || 
    path.join(__dirname, '../../firebase-service-account.json');
  
  serviceAccount = require(serviceAccountPath);
} catch (error) {
  console.error('Error loading Firebase service account:', error);
  throw new Error('Firebase service account file not found. Please check FIREBASE_SERVICE_ACCOUNT_PATH in .env');
}

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || 
      `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app`,
    projectId: process.env.FIREBASE_PROJECT_ID
  });
  console.log('Firebase Admin SDK initialized successfully');
}

// Get Storage bucket
const bucket = admin.storage().bucket();

module.exports = {
  admin,
  bucket
};
```

---

## Step 6: Multer Middleware for File Upload

**File: `src/middleware/upload.middleware.js`**

```javascript
const multer = require('multer');
const path = require('path');

// Configure file size and type limits
const MAX_FILE_SIZE = (process.env.MAX_FILE_SIZE_MB || 10) * 1024 * 1024; // 10MB default
const ALLOWED_MIME_TYPES = ['application/pdf'];

// Configure multer to store files in memory (we'll upload directly to Firebase)
const storage = multer.memoryStorage();

// File filter to only allow PDFs
const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type. Only ${ALLOWED_MIME_TYPES.join(', ')} are allowed.`), false);
  }
};

// Configure multer
const upload = multer({
  storage: storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1 // Only allow one file
  },
  fileFilter: fileFilter
});

// Middleware for single file upload with field name 'pdf'
const uploadSinglePDF = upload.single('pdf');

module.exports = {
  uploadSinglePDF,
  MAX_FILE_SIZE,
  ALLOWED_MIME_TYPES
};
```

---

## Step 7: Validation Utilities

**File: `src/utils/validation.js`**

```javascript
/**
 * Validate upload request
 */
function validateUploadRequest(req) {
  const errors = [];

  // Check if file exists
  if (!req.file) {
    errors.push('PDF file is required');
  }

  // Check if userId is provided
  if (!req.body.userId || req.body.userId.trim() === '') {
    errors.push('User ID is required');
  }

  // Check if serviceId is provided
  if (!req.body.serviceId || req.body.serviceId.trim() === '') {
    errors.push('Service ID is required');
  }

  // Validate userId format (Firebase UID format)
  if (req.body.userId && !/^[a-zA-Z0-9]{20,}$/.test(req.body.userId)) {
    errors.push('Invalid user ID format');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Generate filename for agreement
 */
function generateFileName(userId, serviceId) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `agreement_${userId}_${serviceId}_${timestamp}.pdf`;
}

module.exports = {
  validateUploadRequest,
  generateFileName
};
```

---

## Step 8: Agreement Upload Controller

**File: `src/controllers/agreement.controller.js`**

```javascript
const { bucket } = require('../config/firebase-admin');
const { validateUploadRequest, generateFileName } = require('../utils/validation');

/**
 * Upload agreement PDF to Firebase Storage
 * POST /api/agreements/upload
 * 
 * Request:
 * - multipart/form-data
 * - Field 'pdf': PDF file
 * - Field 'userId': User ID (Firebase UID)
 * - Field 'serviceId': Service ID
 * 
 * Response:
 * {
 *   success: true,
 *   data: {
 *     viewUrl: string,
 *     downloadUrl: string,
 *     fileName: string
 *   }
 * }
 */
async function uploadAgreement(req, res, next) {
  try {
    // Validate request
    const validation = validateUploadRequest(req);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: validation.errors
      });
    }

    const { userId, serviceId } = req.body;
    const file = req.file;

    // Generate filename
    const fileName = generateFileName(userId, serviceId);
    const filePath = `agreements/${fileName}`;

    console.log(`Uploading agreement: ${fileName}`);
    console.log(`User ID: ${userId}, Service ID: ${serviceId}`);
    console.log(`File size: ${file.size} bytes`);

    // Create a file reference in Firebase Storage
    const fileRef = bucket.file(filePath);

    // Upload file to Firebase Storage
    const stream = fileRef.createWriteStream({
      metadata: {
        contentType: 'application/pdf',
        metadata: {
          userId: userId,
          serviceId: serviceId,
          uploadedAt: new Date().toISOString(),
          originalName: file.originalname || fileName
        }
      },
      public: false // Files are not publicly accessible by default
    });

    // Handle upload stream
    stream.on('error', (error) => {
      console.error('Error uploading file to Firebase Storage:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to upload file to storage',
        details: error.message
      });
    });

    stream.on('finish', async () => {
      try {
        // Make the file publicly readable (optional, based on your requirements)
        // If you want files to be private, remove this line
        await fileRef.makePublic();

        // Get download URL
        const downloadUrl = `https://storage.googleapis.com/${bucket.name}/${filePath}`;
        
        // For PDFs, view URL is the same as download URL
        const viewUrl = downloadUrl;

        console.log('File uploaded successfully:', fileName);
        console.log('Download URL:', downloadUrl);

        res.status(200).json({
          success: true,
          data: {
            viewUrl: viewUrl,
            downloadUrl: downloadUrl,
            fileName: fileName
          }
        });
      } catch (error) {
        console.error('Error getting file URL:', error);
        return res.status(500).json({
          success: false,
          error: 'File uploaded but failed to get URL',
          details: error.message
        });
      }
    });

    // Write file buffer to stream
    stream.end(file.buffer);

  } catch (error) {
    console.error('Unexpected error in uploadAgreement:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      details: error.message
    });
  }
}

/**
 * Delete agreement PDF from Firebase Storage
 * DELETE /api/agreements/:fileName
 */
async function deleteAgreement(req, res, next) {
  try {
    const { fileName } = req.params;

    if (!fileName) {
      return res.status(400).json({
        success: false,
        error: 'File name is required'
      });
    }

    const filePath = `agreements/${fileName}`;
    const fileRef = bucket.file(filePath);

    // Check if file exists
    const [exists] = await fileRef.exists();
    if (!exists) {
      return res.status(404).json({
        success: false,
        error: 'File not found'
      });
    }

    // Delete file
    await fileRef.delete();

    console.log('File deleted successfully:', fileName);

    res.status(200).json({
      success: true,
      message: 'File deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting file:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete file',
      details: error.message
    });
  }
}

/**
 * Get agreement URL
 * GET /api/agreements/:fileName/url
 */
async function getAgreementUrl(req, res, next) {
  try {
    const { fileName } = req.params;

    if (!fileName) {
      return res.status(400).json({
        success: false,
        error: 'File name is required'
      });
    }

    const filePath = `agreements/${fileName}`;
    const fileRef = bucket.file(filePath);

    // Check if file exists
    const [exists] = await fileRef.exists();
    if (!exists) {
      return res.status(404).json({
        success: false,
        error: 'File not found'
      });
    }

    // Get download URL
    const [downloadUrl] = await fileRef.getSignedUrl({
      action: 'read',
      expires: '03-09-2491' // Far future date (max allowed)
    });

    res.status(200).json({
      success: true,
      data: {
        viewUrl: downloadUrl,
        downloadUrl: downloadUrl,
        fileName: fileName
      }
    });

  } catch (error) {
    console.error('Error getting file URL:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get file URL',
      details: error.message
    });
  }
}

module.exports = {
  uploadAgreement,
  deleteAgreement,
  getAgreementUrl
};
```

---

## Step 9: API Routes

**File: `src/routes/agreement.routes.js`**

```javascript
const express = require('express');
const router = express.Router();
const { uploadAgreement, deleteAgreement, getAgreementUrl } = require('../controllers/agreement.controller');
const { uploadSinglePDF } = require('../middleware/upload.middleware');

// Upload agreement PDF
router.post('/upload', uploadSinglePDF, uploadAgreement);

// Delete agreement PDF
router.delete('/:fileName', deleteAgreement);

// Get agreement URL
router.get('/:fileName/url', getAgreementUrl);

module.exports = router;
```

---

## Step 10: Error Handling Middleware

**File: `src/middleware/error.middleware.js`**

```javascript
/**
 * Global error handler middleware
 */
function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  // Multer errors
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'File too large',
        details: `Maximum file size is ${process.env.MAX_FILE_SIZE_MB || 10}MB`
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: 'Too many files',
        details: 'Only one file is allowed'
      });
    }
  }

  // Validation errors
  if (err.message && err.message.includes('Invalid file type')) {
    return res.status(400).json({
      success: false,
      error: 'Invalid file type',
      details: err.message
    });
  }

  // Default error
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
}

module.exports = errorHandler;
```

---

## Step 11: Express App Setup

**File: `src/app.js`**

```javascript
const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

// Import routes
const agreementRoutes = require('./routes/agreement.routes');

// Import middleware
const errorHandler = require('./middleware/error.middleware');

// Initialize Express app
const app = express();

// CORS configuration
const corsOptions = {
  origin: process.env.FRONTEND_URL || 'http://localhost:8100',
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

// Body parser middleware (for JSON and URL-encoded data)
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString()
  });
});

// API routes
app.use('/api/agreements', agreementRoutes);

// Error handling middleware (must be last)
app.use(errorHandler);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found'
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`CORS enabled for: ${process.env.FRONTEND_URL || 'http://localhost:8100'}`);
});

module.exports = app;
```

---

## Step 12: Main Entry Point

**File: `server.js` or `index.js`**

```javascript
require('dotenv').config();
const app = require('./src/app');

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Promise Rejection:', err);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});
```

---

## Step 13: Package.json Scripts

**File: `package.json`**

```json
{
  "name": "agreement-upload-api",
  "version": "1.0.0",
  "description": "Backend API for uploading agreements to Firebase Storage",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "test": "echo \"Error: no test specified\" && exit 1"
  },
  "keywords": ["firebase", "storage", "upload", "api"],
  "author": "",
  "license": "ISC",
  "dependencies": {
    "cors": "^2.8.5",
    "dotenv": "^16.3.1",
    "express": "^4.18.2",
    "firebase-admin": "^12.0.0",
    "multer": "^1.4.5-lts.1"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^4.17.21",
    "@types/multer": "^1.4.11",
    "nodemon": "^3.0.2"
  }
}
```

---

## Step 14: .gitignore

**File: `.gitignore`**

```
# Dependencies
node_modules/

# Environment variables
.env
.env.local
.env.production

# Firebase service account (CRITICAL - never commit this!)
firebase-service-account.json
*.json
!package.json
!package-lock.json

# Logs
logs/
*.log
npm-debug.log*

# OS files
.DS_Store
Thumbs.db

# IDE
.vscode/
.idea/
*.swp
*.swo

# Build
dist/
build/
```

---

## Step 15: Frontend Integration

Update your Angular/Ionic frontend service to use the new backend endpoint:

**File: `src/app/services/firebase-storage.service.ts`** (modify the upload method)

```typescript
async uploadAgreementPDF(pdfData: Uint8Array, userId: string, serviceId: string): Promise<StorageUrls> {
  try {
    // Convert Uint8Array to Blob
    const blob = new Blob([pdfData], { type: 'application/pdf' });
    
    // Create FormData
    const formData = new FormData();
    formData.append('pdf', blob, `agreement_${userId}_${serviceId}.pdf`);
    formData.append('userId', userId);
    formData.append('serviceId', serviceId);

    // Upload to backend API
    const response = await fetch(`${environment.apiBaseUrl}/api/agreements/upload`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Upload failed');
    }

    const result = await response.json();
    
    if (!result.success) {
      throw new Error(result.error || 'Upload failed');
    }

    return {
      viewUrl: result.data.viewUrl,
      downloadUrl: result.data.downloadUrl
    };
  } catch (error: any) {
    console.error('Error uploading agreement PDF:', error);
    throw new Error(`Storage upload failed: ${error.message}`);
  }
}
```

**Add to `environment.ts`:**
```typescript
export const environment = {
  // ... existing config
  apiBaseUrl: 'http://localhost:3000' // Your backend URL
};
```

---

## Step 16: Testing the API

### Using cURL:

```bash
# Upload agreement
curl -X POST http://localhost:3000/api/agreements/upload \
  -F "pdf=@/path/to/agreement.pdf" \
  -F "userId=hSXjcyhG1AY2H3fKpoZv7jVMGqR2" \
  -F "serviceId=swing-trade"

# Get agreement URL
curl http://localhost:3000/api/agreements/agreement_userId_serviceId_timestamp.pdf/url

# Delete agreement
curl -X DELETE http://localhost:3000/api/agreements/agreement_userId_serviceId_timestamp.pdf
```

### Using Postman:

1. **POST** `http://localhost:3000/api/agreements/upload`
   - Method: POST
   - Body: form-data
   - Fields:
     - `pdf`: (File) Select PDF file
     - `userId`: (Text) User ID
     - `serviceId`: (Text) Service ID

---

## Step 17: Security Considerations

1. **Authentication**: Add authentication middleware to protect endpoints:
   ```javascript
   // Verify Firebase ID token
   const admin = require('firebase-admin');
   
   async function verifyToken(req, res, next) {
     const token = req.headers.authorization?.split('Bearer ')[1];
     if (!token) {
       return res.status(401).json({ error: 'No token provided' });
     }
     try {
       const decodedToken = await admin.auth().verifyIdToken(token);
       req.user = decodedToken;
       next();
     } catch (error) {
       return res.status(401).json({ error: 'Invalid token' });
     }
   }
   ```

2. **Rate Limiting**: Add rate limiting to prevent abuse
3. **File Validation**: Already implemented - only PDFs allowed
4. **Size Limits**: Already implemented - 10MB max
5. **CORS**: Configured to only allow your frontend domain

---

## Step 18: Deployment Checklist

- [ ] Set up production environment variables
- [ ] Secure Firebase service account file
- [ ] Configure CORS for production frontend URL
- [ ] Set up HTTPS/SSL
- [ ] Add authentication middleware
- [ ] Set up logging and monitoring
- [ ] Configure rate limiting
- [ ] Set up error tracking (e.g., Sentry)
- [ ] Test all endpoints
- [ ] Set up backup for Firebase service account

---

## API Endpoint Summary

### POST `/api/agreements/upload`
Upload agreement PDF to Firebase Storage.

**Request:**
- Content-Type: `multipart/form-data`
- Fields:
  - `pdf`: PDF file (required)
  - `userId`: User ID (required)
  - `serviceId`: Service ID (required)

**Response:**
```json
{
  "success": true,
  "data": {
    "viewUrl": "https://storage.googleapis.com/...",
    "downloadUrl": "https://storage.googleapis.com/...",
    "fileName": "agreement_userId_serviceId_timestamp.pdf"
  }
}
```

### GET `/api/agreements/:fileName/url`
Get signed URL for agreement.

**Response:**
```json
{
  "success": true,
  "data": {
    "viewUrl": "https://storage.googleapis.com/...",
    "downloadUrl": "https://storage.googleapis.com/...",
    "fileName": "agreement_userId_serviceId_timestamp.pdf"
  }
}
```

### DELETE `/api/agreements/:fileName`
Delete agreement from Firebase Storage.

**Response:**
```json
{
  "success": true,
  "message": "File deleted successfully"
}
```

---

## Troubleshooting

### Error: "Firebase service account file not found"
- Check that `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env` points to the correct file
- Verify the file exists and has proper permissions

### Error: "Permission denied"
- Verify Firebase service account has Storage Admin role
- Check Firebase project ID and storage bucket name

### Error: "CORS error"
- Update `FRONTEND_URL` in `.env` to match your frontend URL
- Check CORS configuration in `app.js`

### Error: "File too large"
- Check `MAX_FILE_SIZE_MB` in `.env`
- Verify file size is under the limit

---

## Next Steps

1. Implement authentication middleware
2. Add request logging
3. Set up monitoring and alerts
4. Add unit tests
5. Deploy to production server (Heroku, AWS, etc.)

---

## Notes

- This solution bypasses Firebase Storage security rules by using Admin SDK
- Files are stored in the `agreements/` folder in Firebase Storage
- Files are made publicly readable by default (modify if you need private files)
- The backend validates file type (PDF only) and size (10MB max)
- All uploads are logged for audit purposes

