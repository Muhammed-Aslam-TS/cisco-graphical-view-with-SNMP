import { Router } from 'express';
import { requireApiKey } from '../middleware/auth.js';

export function createSimulatorRoutes(ctrl) {
  const router = Router();

  router.use(requireApiKey);

  router.get('/status', ctrl.getStatus);
  router.get('/interfaces', ctrl.getInterfaces);
  router.get('/traffic', ctrl.getTraffic);
  router.get('/vlans', ctrl.getVlans);
  router.get('/poe', ctrl.getPoe);
  router.get('/neighbors', ctrl.getNeighbors);
  router.get('/scenarios', ctrl.getScenarios);

  router.post('/start', ctrl.startSimulator);
  router.post('/stop', ctrl.stopSimulator);
  router.post('/restart', ctrl.restartSimulator);

  router.post('/traffic/start', ctrl.startTraffic);
  router.post('/traffic/stop', ctrl.stopTraffic);
  router.post('/ports/enable-all', ctrl.enableAllPorts);
  router.post('/ports/disable-all', ctrl.disableAllPorts);
  router.post('/counters/reset', ctrl.resetAllCounters);
  router.post('/random-failures', ctrl.simulateRandomFailures);
  router.post('/scenarios/:id', ctrl.activateScenario);

  router.post('/interfaces/:id/up', ctrl.portUp);
  router.post('/interfaces/:id/down', ctrl.portDown);
  router.post('/interfaces/:id/traffic', ctrl.portTraffic);
  router.post('/interfaces/:id/reset', ctrl.portReset);
  router.put('/interfaces/:id', ctrl.updatePort);

  router.put('/poe/budget', ctrl.updatePoeBudget);

  return router;
}
