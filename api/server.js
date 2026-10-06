// Sobe a API da Ordem em localhost:8899 para desenvolvimento local.
// Em produção o mesmo handler vira função serverless da Vercel em /api/*.
import http from 'node:http';
import handler from './ordem.js';

http.createServer(handler).listen(8899, () =>
  console.log('API da Ordem em http://localhost:8899/api'),
);
