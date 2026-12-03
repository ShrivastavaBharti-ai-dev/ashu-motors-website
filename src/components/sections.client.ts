/**
 * Behaviour of the sections below the hero, shipped as ONE script. On a phone's first load every
 * extra script file is one more request competing with the hero image (the LCP element), and
 * six tiny files cost more than one small one. Each section's code lives next to its markup in
 * <Name>.client.ts; add new below-the-fold section scripts here, not as <script> tags.
 */
import './Marquee.client';
import './Stats.client';
import './Pickup.client';
import './Reviews.client';
import './Visit.client';
import './Faq.client';
