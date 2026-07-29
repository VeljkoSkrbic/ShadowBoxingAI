// Guard position evaluation rules and biomechanics analysis

import type { Keypoint } from './biomechanics';
import {
  getKeypointByIndex,
  MEDIAPIPE_LANDMARKS,
  calculateElbowAngle,
} from './biomechanics';

export interface GuardEvaluation {
  score: number; // 0-100
  feedback: FeedbackMessage[];
  passed: boolean;
  leftHandHeight: number | null;
  rightHandHeight: number | null;
}

export interface FeedbackMessage {
  rule: string;
  message: string;
  passed: boolean;
  severity: 'good' | 'warning' | 'error';
}

/**
 * Evaluate guard position based on biomechanics rules
 * @param keypoints - Array of pose keypoints from MediaPipe
 * @returns GuardEvaluation with score, feedback, and passed status
 */
export function evaluateGuard(keypoints: Keypoint[]): GuardEvaluation {
  const feedback: FeedbackMessage[] = [];
  let score = 0;
  let passed = true;

  // Get keypoints for both arms
  const leftShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER);
  const rightShoulder = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);
  const leftWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_WRIST);
  const rightWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_WRIST);
  const nose = getKeypointByIndex(keypoints, 0); // Nose for reference

  // Calculate hand heights relative to shoulders (lower Y = higher up)
  let leftHandHeight: number | null = null;
  let rightHandHeight: number | null = null;

  if (leftShoulder && leftWrist) {
    leftHandHeight = leftShoulder.y - leftWrist.y; // Positive = hand above shoulder
  }
  if (rightShoulder && rightWrist) {
    rightHandHeight = rightShoulder.y - rightWrist.y; // Positive = hand above shoulder
  }

  // Rule 1: Both hands should be up (above shoulder level)
  const minHandHeight = 50; // Minimum pixels above shoulder
  let handsUpScore = 0;

  if (leftHandHeight === null || rightHandHeight === null) {
    feedback.push({
      rule: 'Hand Position',
      message: 'Cannot detect hand positions. Ensure your full body is visible.',
      passed: false,
      severity: 'error',
    });
    passed = false;
  } else {
    const leftHandUp = leftHandHeight > minHandHeight;
    const rightHandUp = rightHandHeight > minHandHeight;

    if (leftHandUp && rightHandUp) {
      feedback.push({
        rule: 'Hand Position',
        message: 'Great! Both hands are up in guard position.',
        passed: true,
        severity: 'good',
      });
      handsUpScore = 50;
    } else if (leftHandUp || rightHandUp) {
      const whichHand = leftHandUp ? 'right' : 'left';
      feedback.push({
        rule: 'Hand Position',
        message: `Raise your ${whichHand} hand. Both hands should be up in guard.`,
        passed: false,
        severity: 'warning',
      });
      handsUpScore = 25;
      passed = false;
    } else {
      feedback.push({
        rule: 'Hand Position',
        message: 'Raise both hands up to guard position. Hands should be near your face.',
        passed: false,
        severity: 'error',
      });
      passed = false;
    }
  }

  score += handsUpScore;

  // Rule 2: Elbows should be bent (not fully extended)
  const leftElbowAngle = calculateElbowAngle(keypoints, 'left');
  const rightElbowAngle = calculateElbowAngle(keypoints, 'right');

  let elbowScore = 0;
  const minElbowAngle = 90; // Minimum angle for bent elbow
  const maxElbowAngle = 160; // Maximum angle (too extended)

  if (leftElbowAngle !== null && rightElbowAngle !== null) {
    const leftBent = leftElbowAngle < maxElbowAngle && leftElbowAngle > minElbowAngle;
    const rightBent = rightElbowAngle < maxElbowAngle && rightElbowAngle > minElbowAngle;

    if (leftBent && rightBent) {
      feedback.push({
        rule: 'Elbow Position',
        message: 'Good elbow position! Elbows are properly bent.',
        passed: true,
        severity: 'good',
      });
      elbowScore = 50;
    } else if (leftBent || rightBent) {
      const whichArm = leftBent ? 'right' : 'left';
      feedback.push({
        rule: 'Elbow Position',
        message: `Bend your ${whichArm} elbow more. Keep elbows bent in guard position.`,
        passed: false,
        severity: 'warning',
      });
      elbowScore = 25;
      passed = false;
    } else {
      feedback.push({
        rule: 'Elbow Position',
        message: 'Bend your elbows more. In guard, elbows should be at 90-160° angle.',
        passed: false,
        severity: 'error',
      });
      passed = false;
    }
  } else {
    feedback.push({
      rule: 'Elbow Position',
      message: 'Cannot detect elbow angles. Ensure arms are visible.',
      passed: false,
      severity: 'warning',
    });
  }

  score += elbowScore;

  // Rule 3: Hands should be in front of body (not too far to sides)
  if (leftWrist && rightWrist && nose) {
    const leftDistanceFromCenter = Math.abs(leftWrist.x - nose.x);
    const rightDistanceFromCenter = Math.abs(rightWrist.x - nose.x);
    // Use a reasonable pixel distance (assuming 640px width)
    const maxDistance = 200; // Max distance from center

    const leftInFront = leftDistanceFromCenter < maxDistance;
    const rightInFront = rightDistanceFromCenter < maxDistance;

    if (leftInFront && rightInFront) {
      feedback.push({
        rule: 'Hand Position (Front)',
        message: 'Good! Hands are positioned in front of your body.',
        passed: true,
        severity: 'good',
      });
      // This is a bonus, already covered by hands up rule
    } else {
      feedback.push({
        rule: 'Hand Position (Front)',
        message: 'Bring your hands more in front of your body, not to the sides.',
        passed: false,
        severity: 'warning',
      });
      // Small penalty
      score = Math.max(0, score - 10);
    }
  }

  // Cap score at 100 and validate
  score = Math.min(100, Math.max(0, Math.round(score)));
  if (isNaN(score) || !isFinite(score)) {
    score = 0;
  }

  return {
    score,
    feedback,
    passed,
    leftHandHeight,
    rightHandHeight,
  };
}

