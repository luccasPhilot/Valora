import amazonLogo from './logos/amazon.svg';
import appleLogo from './logos/apple.svg';
import claudeLogo from './logos/claude.svg';
import copelLogo from './logos/copel.svg';
import dominosLogo from './logos/dominos.svg';
import ifoodLogo from './logos/ifood.svg';
import interLogo from './logos/inter.svg';
import mercadoPagoLogo from './logos/mercado-pago.svg';
import netflixLogo from './logos/netflix.svg';
import nubankLogo from './logos/nubank.svg';
import picpayLogo from './logos/picpay.svg';
import rennerLogo from './logos/renner.svg';
import santanderLogo from './logos/santander.svg';
import shopeeLogo from './logos/shopee.svg';
import sofisaLogo from './logos/sofisa.svg';
import spotifyLogo from './logos/spotify.svg';
import tiktokLogo from './logos/tiktok.svg';
import uberLogo from './logos/uber.svg';

export interface BrandAsset {
  readonly name: string;
  /** URL do arquivo do próprio app: logo nenhum vem de outro endereço. */
  readonly logo: string;
  /**
   * Só nos bancos: a cor da faixa do card em Contas. É o único lugar com cor de marca fora do
   * logo, por isso fica aqui e não nos componentes (o `check:tokens` barra hex lá).
   */
  readonly color?: string;
}

/**
 * Os ids são o contrato com o catálogo do backend (`backend/src/modules/brands`). Uma marca que o
 * backend conhece e o front não cai no ícone padrão. A origem de cada logo está no README.
 */
export const BRANDS: Readonly<Record<string, BrandAsset>> = {
  santander: { name: 'Santander', logo: santanderLogo, color: '#EA1D25' },
  inter: { name: 'Inter', logo: interLogo, color: '#EA7100' },
  sofisa: { name: 'Banco Sofisa', logo: sofisaLogo, color: '#00A990' },
  picpay: { name: 'PicPay', logo: picpayLogo, color: '#21C25E' },
  nubank: { name: 'Nubank', logo: nubankLogo, color: '#820AD1' },
  'mercado-pago': { name: 'Mercado Pago', logo: mercadoPagoLogo, color: '#00B1EA' },
  spotify: { name: 'Spotify', logo: spotifyLogo },
  apple: { name: 'Apple', logo: appleLogo },
  claude: { name: 'Claude', logo: claudeLogo },
  uber: { name: 'Uber', logo: uberLogo },
  tiktok: { name: 'TikTok', logo: tiktokLogo },
  shopee: { name: 'Shopee', logo: shopeeLogo },
  ifood: { name: 'iFood', logo: ifoodLogo },
  netflix: { name: 'Netflix', logo: netflixLogo },
  amazon: { name: 'Amazon', logo: amazonLogo },
  dominos: { name: "Domino's", logo: dominosLogo },
  copel: { name: 'Copel', logo: copelLogo },
  renner: { name: 'Renner', logo: rennerLogo },
};

export function brandOf(brandId: string | null): BrandAsset | null {
  if (brandId === null) return null;
  return BRANDS[brandId] ?? null;
}
