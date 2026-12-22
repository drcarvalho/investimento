// Identidade do usuário da requisição: conta autenticada ou o usuário
// pessoal padrão ('default') quando a autenticação está desligada.
function resolveUserId(req) {
  return req.user?.id ? String(req.user.id) : 'default';
}

module.exports = { resolveUserId };
