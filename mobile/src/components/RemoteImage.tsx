import React, { useEffect, useState } from 'react';
import { Image, ImageResizeMode, ImageStyle, StyleProp } from 'react-native';
import { resolveMediaUrl } from '../config/apiConfig';

interface RemoteImageProps {
  uri?: string | null;
  style: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  fallback?: React.ReactNode;
}

export function RemoteImage({
  uri,
  style,
  resizeMode = 'cover',
  fallback = null,
}: RemoteImageProps) {
  const resolved = resolveMediaUrl(uri);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return <>{fallback}</>;
  }

  return (
    <Image
      key={resolved}
      source={{ uri: resolved }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
    />
  );
}
