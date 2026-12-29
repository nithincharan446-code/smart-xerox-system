import {Router} from 'express';
import jwt from 'jsonwebtoken';
import {timingSafeEqual} from 'node:crypto';

const router=Router();

router.post('/login',(req,res)=>{
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '').trim();

  const expectedUser = String(process.env.OWNER_USERNAME || 'owner').trim();
  const envPass = String(process.env.OWNER_PASSWORD || 'password123').trim();
  const expectedPass = (envPass === 'change-this-before-deploying' || !envPass) ? 'password123' : envPass;

  const userMatches = username.toLowerCase() === expectedUser.toLowerCase();

  const safeEqual = (a, b) => {
    try {
      const x = Buffer.from(String(a));
      const y = Buffer.from(String(b));
      return x.length === y.length && timingSafeEqual(x, y);
    } catch {
      return false;
    }
  };

  const passMatches = safeEqual(password, expectedPass) || password === expectedPass;

  if (!userMatches || !passMatches) {
    return res.status(401).json({
      message: `Invalid credentials. Received User ID: "${username}". Expected User ID: "${expectedUser}". Ensure caps and spaces are correct.`
    });
  }

  // 30 days token validity for continuous 24/7 shop operation
  const token = jwt.sign(
    { role: 'owner', username: expectedUser },
    process.env.JWT_SECRET || 'fallback-secret',
    { expiresIn: '30d' }
  );

  res.json({ token, expiresIn: 2592000 });
});

export default router;
