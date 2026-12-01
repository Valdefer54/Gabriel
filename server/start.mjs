import { createLocalServer } from './http.mjs';
createLocalServer().listen(4317, '127.0.0.1', () => console.log('Gabriel disponible en 127.0.0.1:4317'));
