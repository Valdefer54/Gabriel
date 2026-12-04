import { createLocalServer } from './http.mjs';
createLocalServer().listen(4317, '127.0.0.1', () => console.log('Gabriel is listening on 127.0.0.1:4317'));
