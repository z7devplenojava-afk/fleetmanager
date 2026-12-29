import React from 'react';

export const PUBLIC_PORTAL_PATHS = [
  '/',
  '/portal',
  '/quem-somos',
  '/servicos-publico',
  '/trabalhe-conosco',
  '/contato',
  '/politicas-privacidade',
  '/termos-condicoes',
  '/player',
  '/login',
  '/facial-login',
  '/cadastro-passageiro',
  '/forgot-password',
  '/reset-password',
  '/request-access',
];

export const isPublicPortalRoute = (pathname: string): boolean => {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  return PUBLIC_PORTAL_PATHS.some(
    (pub) => clean === pub || (pub !== '/' && clean.startsWith(`${pub}/`))
  );
};

// Modal de bloqueio operacional removido permanentemente a pedido do usuário.
export const SubscriptionBlockedModal: React.FC = () => null;
