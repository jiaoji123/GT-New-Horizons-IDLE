const supplementalItemIcons: Readonly<Record<string, string | undefined>> = {
  "dreamcraft:ovenglove": "/nei/dreamcraft/oven-glove-0.png",
  "dreamcraft:ovenglove@1": "/nei/dreamcraft/oven-glove-1.png",
};

export const supplementalItemIcon = (id: string) => supplementalItemIcons[id.toLowerCase()];
