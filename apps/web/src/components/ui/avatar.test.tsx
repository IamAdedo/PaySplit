import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Avatar } from './avatar';

describe('Avatar', () => {
  it('renders initials when there is no image', () => {
    render(<Avatar initials="AS" />);
    expect(screen.getByText('AS')).toBeInTheDocument();
  });

  it('renders the image when a source is provided', () => {
    render(<Avatar src="https://example.test/avatar.png" initials="AS" />);
    const image = screen.getByRole('presentation', { hidden: true });
    expect(image).toBeTruthy();
    const img = document.querySelector('img');
    expect(img).toHaveAttribute('src', 'https://example.test/avatar.png');
  });

  it('falls back to initials when the image fails to load', () => {
    render(<Avatar src="https://example.test/broken.png" initials="AS" />);
    const img = document.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(screen.getByText('AS')).toBeInTheDocument();
  });
});
