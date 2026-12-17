import type { BrandAsset } from '@/lib/brands/brands';

type BrandAvatarSize = 'icon' | 'badge';

// `icon` tem o tamanho do círculo de ícone de categoria; `badge` é o selo do banco no canto dele.
const SIZE_CLASSES: Readonly<Record<BrandAvatarSize, string>> = {
  icon: 'size-10 ring-1 ring-border',
  badge: 'size-4 ring-2 ring-card',
};

interface BrandAvatarProps {
  brand: BrandAsset;
  size?: BrandAvatarSize;
}

/**
 * O logo da marca num círculo. É decorativo: o nome do banco ou a descrição já estão em texto ao
 * lado. O contorno impede que um logo de fundo branco suma no tema claro.
 */
export function BrandAvatar({ brand, size = 'icon' }: BrandAvatarProps) {
  return (
    <img
      src={brand.logo}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`block shrink-0 rounded-full bg-card object-cover ${SIZE_CLASSES[size]}`}
    />
  );
}
