import jwt from 'jsonwebtoken';

export function requireOwner(req, res, next) {
  const h = req.headers.authorization || '';
  const headerToken = h.startsWith('Bearer ') ? h.slice(7) : '';
  const queryToken = String(req.query.token || '');
  const token = headerToken || queryToken;

  try {
    if (!token) throw new Error('Missing token');
    req.owner = jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret');
    next();
  } catch {
    return res.status(401).json({ message: 'Owner authentication required' });
  }
}
