import { z } from 'zod';

// Zod prueba si puede compilar código con `Function()`. En la web lo prohíbe la CSP (ADR 0010) y en
// Workers no existe: se le dice que no lo intente, para que no salte un aviso de seguridad por nada.
z.config({ jitless: true });
