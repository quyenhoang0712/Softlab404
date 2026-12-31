/**
 * PIP's own colours, shared by the 2D companion (PipCharacterSvg) and the 3D desk PIP in the room,
 * so the two can never drift apart.
 */
export const PIP_COLORS = {
  /** Shell, eyes, mouth and antenna tip. */
  body: '#B4BCA8',
  /** Outline, arms, feet, antenna stem and status light. */
  trim: '#88947C',
  /** The face screen. */
  screen: '#292822',
  /** Status light and steam when PIP is cross. */
  heat: '#CB7962',
} as const
