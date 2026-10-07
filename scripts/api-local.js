// Sobe a API da Ordem em localhost:8899 para desenvolvimento.
// Em produção o mesmo handler (api/ordem.js) vira função serverless da Vercel.
// Ele mora fora de api/ de propósito: a Vercel transforma todo .js dessa pasta
// em função, e este arquivo abre um servidor no import.
import http from 'node:http';
import handler from '../api/ordem.js';

http.createServer(handler).listen(8899, () =>
  console.log('API da Ordem em http://localhost:8899/api'),
);
