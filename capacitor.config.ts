const config = {
  appId: "tg.palabre.app",
  appName: "PALABRE",
  webDir: "public",
  server: process.env.PALABRE_WEB_URL
    ? { url: process.env.PALABRE_WEB_URL, cleartext: false }
    : undefined,
  android: { allowMixedContent: false },
  ios: { contentInset: "automatic" },
};

export default config;
