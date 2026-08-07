/**
 * En-têtes de sécurité appliqués à toutes les réponses.
 *
 * Volontairement SANS Content-Security-Policy stricte : Next.js injecte des
 * scripts en ligne, une CSP correcte impose donc un système de nonce par
 * requête. Mal réglée, elle casse l'application sans que personne ne s'en
 * aperçoive tout de suite. C'est un chantier V2, à faire avec un vrai test de
 * non-régression — pas une ligne posée à la va-vite.
 *
 * Les en-têtes ci-dessous, eux, sont sans risque et couvrent les attaques les
 * plus courantes.
 */
const securityHeaders = [
  // Atlas ne doit jamais être affiché dans une iframe : c'est ce qui rend
  // possible le détournement de clic (l'utilisateur croit cliquer sur un site
  // anodin et valide en réalité une action dans Atlas).
  { key: 'X-Frame-Options', value: 'DENY' },

  // Empêche le navigateur de deviner un type MIME : un fichier téléversé ne
  // peut pas être réinterprété comme du script.
  { key: 'X-Content-Type-Options', value: 'nosniff' },

  // Ne fuite pas l'URL complète (qui contient des identifiants) vers l'extérieur.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },

  // Aucune de ces API n'est utilisée : on les refuse explicitement.
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Le numéro de version de Next.js n'apprend rien d'utile à un utilisateur,
  // mais renseigne un attaquant sur les vulnérabilités applicables.
  poweredByHeader: false,

  experimental: {
    typedRoutes: true,
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // Les webhooks et la sonde de santé ne doivent jamais être mis en cache
        // par un intermédiaire.
        source: '/api/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }],
      },
    ];
  },
};

export default nextConfig;
