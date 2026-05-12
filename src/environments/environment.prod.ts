// Production Environment Configuration
export const environment = {
  production: true,
  firebase: {
    apiKey: "AIzaSyCV8_CE8XH_OXyIhtUrejvvH4BRFmfpf9Y",
    authDomain: "travestingmoney-5d9f9.firebaseapp.com",
    projectId: "travestingmoney-5d9f9",
    storageBucket: "travestingmoney-5d9f9.firebasestorage.app",
    messagingSenderId: "896872312270",
    appId: "1:896872312270:web:7bcc11ffb16ada4c334f9f",
    measurementId: "G-S4T735QWJD"
  },
  digilocker: {
    apiKey: 'key_live_75bf075a490743228a15ddde2947f1a5',
    apiSecret: 'secret_live_0f316b565ddf42658f52704745d471cf',
    apiVersion: '1.0',
    baseUrl: 'https://api.travestingmoney.com',
    redirectUrl: 'https://travesting-user.web.app/services' // Production redirect URL
  },
  apiUrl: 'https://api.travestingmoney.com', // Backend API URL for agreement uploads
  useSignSecure: true
};
