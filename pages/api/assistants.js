const rateLimitMap = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxRequests = 100;
  
  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }
  
  const userLimit = rateLimitMap.get(ip);
  
  if (now > userLimit.resetTime) {
    userLimit.count = 1;
    userLimit.resetTime = now + windowMs;
    return { allowed: true, remaining: maxRequests - 1 };
  }
  
  userLimit.count++;
  
  if (userLimit.count > maxRequests) {
    return { allowed: false, remaining: 0, resetTime: userLimit.resetTime };
  }
  
  return { allowed: true, remaining: maxRequests - userLimit.count };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const ip = req.headers['x-forwarded-for']?.split(',')[0] || 
             req.headers['x-real-ip'] || 
             req.socket.remoteAddress;
  
  const rateLimit = checkRateLimit(ip);
  
  res.setHeader('X-RateLimit-Limit', '100');
  res.setHeader('X-RateLimit-Remaining', rateLimit.remaining.toString());
  
  if (!rateLimit.allowed) {
    const resetDate = new Date(rateLimit.resetTime);
    res.setHeader('X-RateLimit-Reset', resetDate.toISOString());
    return res.status(429).json({ 
      error: 'Muitas requisições. Tente novamente em alguns minutos.',
      resetTime: resetDate.toISOString()
    });
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    console.error('OPENAI_API_KEY não configurada');
    return res.status(500).json({ 
      error: 'Servidor não configurado. Configure OPENAI_API_KEY nas variáveis de ambiente.' 
    });
  }

  try {
    const response = await fetch('https://api.openai.com/v1/assistants', {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'OpenAI-Beta': 'assistants=v2',
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenAI API Error:', response.status, errorText);
      
      if (response.status === 401) {
        return res.status(401).json({ error: 'API Key inválida ou expirada' });
      }
      
      if (response.status === 429) {
        return res.status(429).json({ error: 'Limite de rate da OpenAI excedido' });
      }
      
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    res.status(200).json(data);
  } catch (error) {
    console.error('Error fetching assistants:', error);
    res.status(500).json({ 
      error: 'Falha ao buscar assistants',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}
