// Development Environment Configuration
// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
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
    // apiKey: 'key_test_45c077986a4f4fffa8ac5c48d8cc89dd',
    apiSecret: 'secret_live_0f316b565ddf42658f52704745d471cf',
    // apiSecret: 'secret_test_0f316b565ddf42658f52704745d471cf',
    apiVersion: '1.0',
    baseUrl: 'https://api.travestingmoney.com',
    redirectUrl: 'https://travesting-user.web.app/services' // Development redirect URL
  },
  apiUrl: 'https://api.travestingmoney.com', // Backend API URL for agreement uploads
  /** When true, agreements go through Sign Secure (server env USE_SIGNSECURE must match). */
  useSignSecure: true
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
