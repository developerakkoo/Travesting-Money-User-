const PROXY_CONFIG = {
  "/api/digilocker": {
    target: "https://api.sandbox.co.in",
    secure: true,
    changeOrigin: true,
    pathRewrite: {
      "^/api/digilocker": ""
    },
    logLevel: "debug",
    onProxyReq: (proxyReq, req, res) => {
      console.log('Proxying request:', req.method, req.url, '->', proxyReq.path);
    },
    onError: (err, req, res) => {
      console.error('Proxy error:', err);
    }
  },
  "/api/agreements": {
    target: "https://api.travestingmoney.com",
    secure: true,
    changeOrigin: true,
    logLevel: "debug",
    onProxyReq: (proxyReq, req, res) => {
      console.log('Proxying agreement request:', req.method, req.url, '->', proxyReq.path);
    },
    onError: (err, req, res) => {
      console.error('Agreement proxy error:', err);
    }
  }
};

module.exports = PROXY_CONFIG;
