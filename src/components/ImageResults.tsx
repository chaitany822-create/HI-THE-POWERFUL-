/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 High-Resolution Multi-Source Image Discovery Gallery
 */

import React from 'react';
import { SearchResultItem } from '../engine/types';
import { HIDiscoveryWorkspace } from './HIDiscoveryWorkspace';

interface ImageResultsProps {
  items: SearchResultItem[];
  query?: string;
  theme?: 'dark' | 'light';
}

export const ImageResults: React.FC<ImageResultsProps> = ({ items, query, theme = 'dark' }) => {
  const effectiveQuery =
    (query && query.trim()) ||
    items[0]?.document?.title ||
    'Show me images of Saturn';

  return (
    <HIDiscoveryWorkspace
      initialQuery={effectiveQuery}
      embeddedInSearch={true}
      theme={theme}
    />
  );
};

