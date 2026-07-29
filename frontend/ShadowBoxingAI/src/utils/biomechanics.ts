// Biomechanics utility functions for pose analysis

export interface Keypoint {
  x: number;
  y: number;
  score?: number;
  confidence?: number;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Calculate the distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Calculate the angle at point2 (vertex) between point1 and point3
 * Returns angle in degrees (0-180)
 * Example: calculateAngle(shoulder, elbow, wrist) gives elbow angle
 */
export function calculateAngle(p1: Point, p2: Point, p3: Point): number {
  // Validate inputs to prevent NaN
  if (!p1 || !p2 || !p3) return NaN;
  if (typeof p1.x !== 'number' || typeof p1.y !== 'number' ||
      typeof p2.x !== 'number' || typeof p2.y !== 'number' ||
      typeof p3.x !== 'number' || typeof p3.y !== 'number') {
    return NaN;
  }
  if (isNaN(p1.x) || isNaN(p1.y) || isNaN(p2.x) || isNaN(p2.y) || 
      isNaN(p3.x) || isNaN(p3.y) || !isFinite(p1.x) || !isFinite(p1.y) ||
      !isFinite(p2.x) || !isFinite(p2.y) || !isFinite(p3.x) || !isFinite(p3.y)) {
    return NaN;
  }

  // Calculate distances
  const a = distance(p2, p3); // elbow to wrist
  const b = distance(p1, p2); // shoulder to elbow
  const c = distance(p1, p3); // shoulder to wrist

  // Avoid division by zero
  if (a === 0 || b === 0 || isNaN(a) || isNaN(b) || isNaN(c)) {
    return NaN;
  }

  // Law of cosines: cos(C) = (a² + b² - c²) / (2ab)
  const cosC = (a * a + b * b - c * c) / (2 * a * b);
  
  // Clamp to valid range for acos
  const clampedCos = Math.max(-1, Math.min(1, cosC));
  
  // Convert to degrees
  const angle = Math.acos(clampedCos) * (180 / Math.PI);
  
  // Final validation
  return isNaN(angle) || !isFinite(angle) ? NaN : angle;
}

// MediaPipe landmark names for pose detection (33 landmarks total)
export const MEDIAPIPE_LANDMARKS = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

/**
 * Get keypoint by index (for PoseNet compatibility)
 * Also supports MediaPipe format where keypoints may be objects with name property
 */
export function getKeypointByIndex(
  keypoints: Keypoint[],
  index: number
): Keypoint | null {
  if (index < 0 || index >= keypoints.length) {
    return null;
  }
  const kp = keypoints[index];
  // Validate keypoint to prevent NaN
  if (!kp || typeof kp.x !== 'number' || typeof kp.y !== 'number') {
    return null;
  }
  if (isNaN(kp.x) || isNaN(kp.y) || !isFinite(kp.x) || !isFinite(kp.y)) {
    return null;
  }
  return kp;
}

/**
 * Get keypoint by MediaPipe landmark name
 * MediaPipe uses named landmarks like 'LEFT_SHOULDER', 'RIGHT_ELBOW', etc.
 */
export function getKeypointByName(
  keypoints: Keypoint[],
  name: string
): Keypoint | null {
  // If keypoints is an array of objects with 'name' property (MediaPipe format)
  if (keypoints.length > 0 && 'name' in keypoints[0]) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const found: any = keypoints.find((kp: any) => kp.name === name || kp.name === name.toLowerCase());
    if (!found) return null;
    // Validate
    if (typeof found.x !== 'number' || typeof found.y !== 'number') return null;
    if (isNaN(found.x) || isNaN(found.y) || !isFinite(found.x) || !isFinite(found.y)) return null;
    return { x: found.x, y: found.y, score: found.score || found.visibility || 0 };
  }
  return null;
}

/**
 * Determine which hand is punching based on arm extension
 * Returns 'left' or 'right' based on which arm is more extended
 * Supports both MediaPipe (by index) and PoseNet formats
 */
export function detectPunchingHand(keypoints: Keypoint[]): 'left' | 'right' {
  // Try MediaPipe format first (indexed by landmark index)
  let leftShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
  let rightShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
  let leftWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_WRIST);
  let rightWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_WRIST);

  // Fallback to PoseNet format if MediaPipe format doesn't work
  if (!leftShoulder || !rightShoulder || !leftWrist || !rightWrist) {
    leftShoulder = getKeypointByIndex(keypoints, 5); // PoseNet leftShoulder
    rightShoulder = getKeypointByIndex(keypoints, 6); // PoseNet rightShoulder
    leftWrist = getKeypointByIndex(keypoints, 9); // PoseNet leftWrist
    rightWrist = getKeypointByIndex(keypoints, 10); // PoseNet rightWrist
  }

  if (!leftShoulder || !rightShoulder || !leftWrist || !rightWrist) {
    // Default to right if we can't determine
    return 'right';
  }

  // Calculate distance from shoulder to wrist for each arm
  const leftExtension = distance(leftShoulder, leftWrist);
  const rightExtension = distance(rightShoulder, rightWrist);

  // More extended arm = punching hand
  return leftExtension > rightExtension ? 'left' : 'right';
}

/**
 * Calculate elbow angle for a given hand
 * Returns angle in degrees (0-180) or NaN if invalid
 * Supports both MediaPipe and PoseNet formats
 */
export function calculateElbowAngle(
  keypoints: Keypoint[],
  hand: 'left' | 'right'
): number | null {
  let shoulder: Keypoint | null = null;
  let elbow: Keypoint | null = null;
  let wrist: Keypoint | null = null;

  // Try MediaPipe format first (better accuracy)
  if (hand === 'left') {
    shoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
    elbow = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_ELBOW);
    wrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_WRIST);
  } else {
    shoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
    elbow = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_ELBOW);
    wrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_WRIST);
  }

  // Fallback to PoseNet format
  if (!shoulder || !elbow || !wrist) {
    if (hand === 'left') {
      shoulder = getKeypointByIndex(keypoints, 5); // PoseNet leftShoulder
      elbow = getKeypointByIndex(keypoints, 7);    // PoseNet leftElbow
      wrist = getKeypointByIndex(keypoints, 9);    // PoseNet leftWrist
    } else {
      shoulder = getKeypointByIndex(keypoints, 6); // PoseNet rightShoulder
      elbow = getKeypointByIndex(keypoints, 8);     // PoseNet rightElbow
      wrist = getKeypointByIndex(keypoints, 10);   // PoseNet rightWrist
    }
  }

  if (!shoulder || !elbow || !wrist) {
    return null;
  }

  // Check confidence scores if available
  const minConfidence = 0.3; // Lower threshold for MediaPipe
  if (
    (shoulder.score !== undefined && shoulder.score < minConfidence) ||
    (elbow.score !== undefined && elbow.score < minConfidence) ||
    (wrist.score !== undefined && wrist.score < minConfidence)
  ) {
    return null; // Not confident enough
  }

  const angle = calculateAngle(shoulder, elbow, wrist);
  
  // Return null if angle is invalid (NaN)
  return isNaN(angle) || !isFinite(angle) ? null : angle;
}

/**
 * Calculate knee angle for a given leg
 * Returns angle in degrees (0-180) or null if invalid
 * Measures angle at knee (hip-knee-ankle)
 */
export function calculateKneeAngle(
  keypoints: Keypoint[],
  side: 'left' | 'right'
): number | null {
  let hip: Keypoint | null = null;
  let knee: Keypoint | null = null;
  let ankle: Keypoint | null = null;

  if (side === 'left') {
    hip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_HIP);
    knee = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_KNEE);
    ankle = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_ANKLE);
  } else {
    hip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_HIP);
    knee = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_KNEE);
    ankle = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_ANKLE);
  }

  if (!hip || !knee || !ankle) {
    return null;
  }

  // Check confidence scores if available
  const minConfidence = 0.3;
  if (
    (hip.score !== undefined && hip.score < minConfidence) ||
    (knee.score !== undefined && knee.score < minConfidence) ||
    (ankle.score !== undefined && ankle.score < minConfidence)
  ) {
    return null;
  }

  const angle = calculateAngle(hip, knee, ankle);
  return isNaN(angle) || !isFinite(angle) ? null : angle;
}

/**
 * Get guard hand (non-punching hand) position relative to shoulder
 * Returns height difference (positive = hand above shoulder)
 */
export function getGuardHandPosition(
  keypoints: Keypoint[],
  punchingHand: 'left' | 'right'
): { height: number; isUp: boolean } | null {
  const guardHand = punchingHand === 'left' ? 'right' : 'left';
  
  let guardWrist: Keypoint | null = null;
  let guardShoulder: Keypoint | null = null;

  if (guardHand === 'left') {
    guardWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_WRIST);
    guardShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
  } else {
    guardWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_WRIST);
    guardShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
  }

  if (!guardWrist || !guardShoulder) {
    return null;
  }

  // Height difference (lower Y = higher up on screen)
  const height = guardShoulder.y - guardWrist.y;
  const isUp = height > 50; // Hand is at least 50px above shoulder

  return { height, isUp };
}

/**
 * Calculate shoulder rotation (how far forward the punching shoulder is)
 * Returns rotation value (positive = forward rotation)
 */
export function calculateShoulderRotation(
  keypoints: Keypoint[],
  punchingHand: 'left' | 'right'
): number | null {
  let punchingShoulder: Keypoint | null = null;
  let guardShoulder: Keypoint | null = null;

  if (punchingHand === 'left') {
    punchingShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
    guardShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
  } else {
    punchingShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
    guardShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
  }

  if (!punchingShoulder || !guardShoulder) {
    return null;
  }

  // X difference (forward rotation = punching shoulder more forward in X)
  // For right hand punch, forward = higher X value
  // For left hand punch, forward = lower X value
  const rotation = punchingHand === 'right' 
    ? punchingShoulder.x - guardShoulder.x
    : guardShoulder.x - punchingShoulder.x;

  return isNaN(rotation) || !isFinite(rotation) ? null : rotation;
}

/**
 * Calculate hip rotation (how far forward the punching side hip is)
 * Returns rotation value (positive = forward rotation)
 */
export function calculateHipRotation(
  keypoints: Keypoint[],
  punchingHand: 'left' | 'right'
): number | null {
  let punchingHip: Keypoint | null = null;
  let guardHip: Keypoint | null = null;

  if (punchingHand === 'left') {
    punchingHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_HIP);
    guardHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_HIP);
  } else {
    punchingHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_HIP);
    guardHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_HIP);
  }

  if (!punchingHip || !guardHip) {
    return null;
  }

  // X difference (forward rotation = punching hip more forward)
  const rotation = punchingHand === 'right'
    ? punchingHip.x - guardHip.x
    : guardHip.x - punchingHip.x;

  return isNaN(rotation) || !isFinite(rotation) ? null : rotation;
}

/**
 * Check stance balance (shoulders aligned over hips, not leaning too far)
 * Returns balance score (0-1, where 1 = perfect balance)
 */
export function checkStanceBalance(keypoints: Keypoint[]): number | null {
  const leftShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
  const rightShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
  const leftHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_HIP);
  const rightHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_HIP);
  const nose = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.NOSE);

  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip || !nose) {
    return null;
  }

  // Calculate shoulder center and hip center
  const shoulderCenterX = (leftShoulder.x + rightShoulder.x) / 2;
  const hipCenterX = (leftHip.x + rightHip.x) / 2;
  const shoulderCenterY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipCenterY = (leftHip.y + rightHip.y) / 2;

  // Check if shoulders are aligned over hips (X alignment)
  const xAlignment = Math.abs(shoulderCenterX - hipCenterX);
  const maxAlignment = 50; // Max pixels difference for good balance

  // Check if not leaning too far forward (Y difference should be reasonable)
  const yDifference = shoulderCenterY - hipCenterY;
  const minYDiff = 100; // Minimum expected Y difference (shoulders above hips)
  const maxYDiff = 300; // Maximum (not leaning too far forward)

  let balanceScore = 1.0;

  // Penalize for X misalignment
  if (xAlignment > maxAlignment) {
    balanceScore -= (xAlignment - maxAlignment) / 100;
  }

  // Penalize for leaning too far forward or back
  if (yDifference < minYDiff || yDifference > maxYDiff) {
    balanceScore -= 0.3;
  }

  balanceScore = Math.max(0, Math.min(1, balanceScore));
  return isNaN(balanceScore) || !isFinite(balanceScore) ? null : balanceScore;
}

/**
 * Check wrist alignment (wrist should be in line with elbow and shoulder)
 * Returns alignment score (0-1, where 1 = perfect alignment)
 */
export function checkWristAlignment(
  keypoints: Keypoint[],
  punchingHand: 'left' | 'right'
): number | null {
  let shoulder: Keypoint | null = null;
  let elbow: Keypoint | null = null;
  let wrist: Keypoint | null = null;

  if (punchingHand === 'left') {
    shoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
    elbow = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_ELBOW);
    wrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_WRIST);
  } else {
    shoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
    elbow = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_ELBOW);
    wrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_WRIST);
  }

  if (!shoulder || !elbow || !wrist) {
    return null;
  }

  // Calculate if wrist is in line with shoulder-elbow line
  // Use cross product to check if wrist is on the line
  const dx1 = elbow.x - shoulder.x;
  const dy1 = elbow.y - shoulder.y;
  const dx2 = wrist.x - elbow.x;
  const dy2 = wrist.y - elbow.y;

  // Calculate angle between the two vectors
  const dot = dx1 * dx2 + dy1 * dy2;
  const mag1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
  const mag2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);

  if (mag1 === 0 || mag2 === 0) {
    return null;
  }

  const cosAngle = dot / (mag1 * mag2);
  const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle))) * (180 / Math.PI);

  // Perfect alignment = angle close to 180° (straight line)
  // Score based on how close to 180°
  const alignmentScore = 1 - Math.abs(180 - angle) / 180;
  return isNaN(alignmentScore) || !isFinite(alignmentScore) ? null : Math.max(0, alignmentScore);
}

