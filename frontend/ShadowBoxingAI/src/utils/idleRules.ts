// Idle/Nothing stance evaluation rules and biomechanics analysis

import type { Keypoint } from './biomechanics';
import {
  getKeypointByIndex,
  MEDIAPIPE_LANDMARKS,
  calculateElbowAngle,
} from './biomechanics';

export interface IdleEvaluation {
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
 * Evaluate idle/nothing stance (hands at sides, relaxed)
 * @param keypoints - Array of pose keypoints from MediaPipe
 * @returns IdleEvaluation with score, feedback, and passed status
 */
export function evaluateIdle(keypoints: Keypoint[]): IdleEvaluation {
  const feedback: FeedbackMessage[] = [];
  let score = 0;
  let passed = true;

  // Get keypoints for both arms
  const leftWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_WRIST);
  const rightWrist = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_WRIST);
  const leftHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_HIP);
  const rightHip = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_HIP);

  // Calculate hand heights relative to hips (positive = hand below hip)
  let leftHandHeight: number | null = null;
  let rightHandHeight: number | null = null;

  if (leftHip && leftWrist) {
    leftHandHeight = leftWrist.y - leftHip.y; // Positive = hand below hip
  }
  if (rightHip && rightWrist) {
    rightHandHeight = rightWrist.y - rightHip.y; // Positive = hand below hip
  }

  // Rule 1: Hands should be down (at or below hip level)
  const maxHandHeight = 100; // Maximum pixels below hip (hands should be near sides)
  let handsDownScore = 0;

  if (leftHandHeight === null || rightHandHeight === null) {
    feedback.push({
      rule: 'Hand Position',
      message: 'Cannot detect hand positions. Ensure your full body is visible.',
      passed: false,
      severity: 'error',
    });
    passed = false;
  } else {
    // For idle, hands should be near hip level (within reasonable range)
    const leftHandNearHip = leftHandHeight > -50 && leftHandHeight < maxHandHeight;
    const rightHandNearHip = rightHandHeight > -50 && rightHandHeight < maxHandHeight;

    if (leftHandNearHip && rightHandNearHip) {
      feedback.push({
        rule: 'Hand Position',
        message: 'Good! Hands are relaxed at your sides.',
        passed: true,
        severity: 'good',
      });
      handsDownScore = 50;
    } else if (leftHandNearHip || rightHandNearHip) {
      const whichHand = leftHandNearHip ? 'right' : 'left';
      feedback.push({
        rule: 'Hand Position',
        message: `Lower your ${whichHand} hand. Keep hands relaxed at your sides.`,
        passed: false,
        severity: 'warning',
      });
      handsDownScore = 25;
      passed = false;
    } else {
      feedback.push({
        rule: 'Hand Position',
        message: 'Lower your hands to your sides. Keep them relaxed and at hip level.',
        passed: false,
        severity: 'error',
      });
      passed = false;
    }
  }

  score += handsDownScore;

  // Rule 2: Arms should be relaxed (elbows not too bent, not too extended)
  const leftElbowAngle = calculateElbowAngle(keypoints, 'left');
  const rightElbowAngle = calculateElbowAngle(keypoints, 'right');

  let elbowScore = 0;
  const minElbowAngle = 150; // Arms should be mostly straight when relaxed

  if (leftElbowAngle !== null && rightElbowAngle !== null) {
    const leftRelaxed = leftElbowAngle >= minElbowAngle;
    const rightRelaxed = rightElbowAngle >= minElbowAngle;

    if (leftRelaxed && rightRelaxed) {
      feedback.push({
        rule: 'Arm Position',
        message: 'Good! Arms are relaxed and straight.',
        passed: true,
        severity: 'good',
      });
      elbowScore = 50;
    } else if (leftRelaxed || rightRelaxed) {
      const whichArm = leftRelaxed ? 'right' : 'left';
      feedback.push({
        rule: 'Arm Position',
        message: `Relax your ${whichArm} arm. Keep it straight and at your side.`,
        passed: false,
        severity: 'warning',
      });
      elbowScore = 25;
      passed = false;
    } else {
      feedback.push({
        rule: 'Arm Position',
        message: 'Relax your arms. Keep them straight and hanging naturally at your sides.',
        passed: false,
        severity: 'error',
      });
      passed = false;
    }
  } else {
    feedback.push({
      rule: 'Arm Position',
      message: 'Cannot detect arm position. Ensure arms are visible.',
      passed: false,
      severity: 'warning',
    });
  }

  score += elbowScore;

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

