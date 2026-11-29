// Entry point. The app itself is assembled in app.ts, which stays importable
// without binding a port so the integration tests can drive it directly.
import { app, PORT, localIP } from './app.js';
import { scheduleCleanup } from './lib/cleanup.service.js';

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📊 API endpoint: http://localhost:${PORT}/api`);
  console.log(`🌐 Network access: http://${localIP}:${PORT}`);
  console.log(`📡 API accessible from network: http://${localIP}:${PORT}/api`);
  console.log(`\n💡 To access from other devices:`);
  console.log(`   Frontend: Update .env with VITE_API_BASE_URL=http://${localIP}:${PORT}/api`);
  console.log(`   Direct API: http://${localIP}:${PORT}/api`);
});

scheduleCleanup();
