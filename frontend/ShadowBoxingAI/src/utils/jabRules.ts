// Jab evaluation rules and biomechanics analysis

import type { Keypoint } from './biomechanics';
import {
  detectPunchingHand,
  calculateElbowAngle,
  calculateKneeAngle,
  getGuardHandPosition,
  calculateShoulderRotation,
  calculateHipRotation,
  checkStanceBalance,
  checkWristAlignment,
  getKeypointByIndex,
  MEDIAPIPE_LANDMARKS,
} from './biomechanics';

export interface JabEvaluation {
  score: number; // 0-100
  feedback: FeedbackMessage[];
  passed: boolean;
  punchingHand: 'left' | 'right';
  elbowAngle: number | null;
  kneeAngle: number | null;
  guardHandUp: boolean | null;
  shoulderRotation: number | null;
  hipRotation: number | null;
  stanceBalance: number | null;
  wristAlignment: number | null;
}

export interface FeedbackMessage {
  rule: string;
  message: string;
  passed: boolean;
  severity: 'good' | 'warning' | 'error';
}

/**
 * Evaluate a jab punch based on biomechanics rules
 * @param keypoints - Array of pose keypoints from PoseNet
 * @param punchingHand - Optional: specify which hand is punching, or auto-detect
 * @returns JabEvaluation with score, feedback, and passed status
 */
export function evaluateJab(
  keypoints: Keypoint[],
  punchingHand?: 'left' | 'right'
): JabEvaluation {
  // Auto-detect punching hand if not provided
  const hand = punchingHand || detectPunchingHand(keypoints);

  // Calculate all biomechanics measurements
  const elbowAngle = calculateElbowAngle(keypoints, hand);
  const leftKneeAngle = calculateKneeAngle(keypoints, 'left');
  const rightKneeAngle = calculateKneeAngle(keypoints, 'right');
  const guardHand = getGuardHandPosition(keypoints, hand);
  const shoulderRotation = calculateShoulderRotation(keypoints, hand);
  const hipRotation = calculateHipRotation(keypoints, hand);
  const stanceBalance = checkStanceBalance(keypoints);
  const wristAlignment = checkWristAlignment(keypoints, hand);
  const nose = getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.NOSE);
  const punchingShoulder = hand === 'left' 
    ? getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.LEFT_SHOULDER)
    : getKeypointByIndex(keypoints, MEDIAPIPE_LANDMARKS.RIGHT_SHOULDER);

  const feedback: FeedbackMessage[] = [];
  let score = 0;
  let passed = true;

  // Rule 1: Arm Extension (20 points)
  if (elbowAngle === null || isNaN(elbowAngle) || !isFinite(elbowAngle)) {
    feedback.push({
      rule: 'Arm Extension',
      message: 'Cannot detect arm position. Ensure your full body is visible.',
      passed: false,
      severity: 'error',
    });
    passed = false;
  } else {
    const validAngle = Math.max(0, Math.min(180, elbowAngle));
    if (validAngle > 160) {
      feedback.push({
        rule: 'Arm Extension',
        message: 'Great extension! Arm is fully extended.',
        passed: true,
        severity: 'good',
      });
      score += 20;
    } else if (validAngle > 140) {
      feedback.push({
        rule: 'Arm Extension',
        message: `Extend your arm more. Current angle: ${validAngle.toFixed(0)}° (target: >160°)`,
        passed: false,
        severity: 'warning',
      });
      score += (validAngle / 160) * 20;
      passed = false;
    } else {
      feedback.push({
        rule: 'Arm Extension',
        message: `Arm not fully extended. Current angle: ${validAngle.toFixed(0)}° (target: >160°)`,
        passed: false,
        severity: 'error',
      });
      score += (validAngle / 160) * 20;
      passed = false;
    }
  }

  // Rule 2: Knee Bend (15 points)
  const kneeAngle = hand === 'left' ? leftKneeAngle : rightKneeAngle;
  if (kneeAngle === null || isNaN(kneeAngle) || !isFinite(kneeAngle)) {
    feedback.push({
      rule: 'Knee Bend',
      message: 'Cannot detect knee position. Ensure your full body is visible.',
      passed: false,
      severity: 'warning',
    });
  } else {
    const validKneeAngle = Math.max(0, Math.min(180, kneeAngle));
    if (validKneeAngle >= 150 && validKneeAngle <= 170) {
      feedback.push({
        rule: 'Knee Bend',
        message: 'Good knee position! Knees are slightly bent for power.',
        passed: true,
        severity: 'good',
      });
      score += 15;
    } else if (validKneeAngle > 170) {
      feedback.push({
        rule: 'Knee Bend',
        message: `Bend your knees slightly. Current angle: ${validKneeAngle.toFixed(0)}° (target: 150-170°)`,
        passed: false,
        severity: 'warning',
      });
      score += 10;
      passed = false;
    } else {
      feedback.push({
        rule: 'Knee Bend',
        message: `Knees too bent. Current angle: ${validKneeAngle.toFixed(0)}° (target: 150-170°)`,
        passed: false,
        severity: 'warning',
      });
      score += 5;
      passed = false;
    }
  }

  // Rule 3: Guard Hand Position (15 points)
  if (guardHand === null) {
    feedback.push({
      rule: 'Guard Hand',
      message: 'Cannot detect guard hand position.',
      passed: false,
      severity: 'warning',
    });
  } else {
    if (guardHand.isUp) {
      feedback.push({
        rule: 'Guard Hand',
        message: 'Excellent! Guard hand is up protecting your face.',
        passed: true,
        severity: 'good',
      });
      score += 15;
    } else {
      feedback.push({
        rule: 'Guard Hand',
        message: 'Keep your guard hand up near your face for protection.',
        passed: false,
        severity: 'error',
      });
      // Partial score based on height
      if (guardHand.height > 0) {
        score += (guardHand.height / 50) * 15;
      }
      passed = false;
    }
  }

  // Rule 4: Shoulder Rotation (15 points)
  if (shoulderRotation === null || isNaN(shoulderRotation) || !isFinite(shoulderRotation)) {
    feedback.push({
      rule: 'Shoulder Rotation',
      message: 'Cannot detect shoulder rotation.',
      passed: false,
      severity: 'warning',
    });
  } else {
    if (shoulderRotation > 20) {
      feedback.push({
        rule: 'Shoulder Rotation',
        message: 'Great shoulder rotation! Adding power to your punch.',
        passed: true,
        severity: 'good',
      });
      score += 15;
    } else if (shoulderRotation > 10) {
      feedback.push({
        rule: 'Shoulder Rotation',
        message: 'Rotate your punching shoulder more forward for added power.',
        passed: false,
        severity: 'warning',
      });
      score += (shoulderRotation / 20) * 15;
      passed = false;
    } else {
      feedback.push({
        rule: 'Shoulder Rotation',
        message: 'Rotate your punching shoulder forward to generate more power.',
        passed: false,
        severity: 'error',
      });
      score += (shoulderRotation / 20) * 15;
      passed = false;
    }
  }

  // Rule 5: Hip Rotation (10 points)
  if (hipRotation === null || isNaN(hipRotation) || !isFinite(hipRotation)) {
    feedback.push({
      rule: 'Hip Rotation',
      message: 'Cannot detect hip rotation.',
      passed: false,
      severity: 'warning',
    });
  } else {
    if (hipRotation > 15) {
      feedback.push({
        rule: 'Hip Rotation',
        message: 'Good hip engagement! Hips rotating with the punch.',
        passed: true,
        severity: 'good',
      });
      score += 10;
    } else if (hipRotation > 5) {
      feedback.push({
        rule: 'Hip Rotation',
        message: 'Rotate your hips slightly more with the punch for power.',
        passed: false,
        severity: 'warning',
      });
      score += (hipRotation / 15) * 10;
      passed = false;
    } else {
      feedback.push({
        rule: 'Hip Rotation',
        message: 'Engage your hips by rotating them with the punch.',
        passed: false,
        severity: 'error',
      });
      score += (hipRotation / 15) * 10;
      passed = false;
    }
  }

  // Rule 6: Stance Balance (10 points)
  if (stanceBalance === null || isNaN(stanceBalance) || !isFinite(stanceBalance)) {
    feedback.push({
      rule: 'Stance Balance',
      message: 'Cannot evaluate stance balance.',
      passed: false,
      severity: 'warning',
    });
  } else {
    if (stanceBalance > 0.8) {
      feedback.push({
        rule: 'Stance Balance',
        message: 'Excellent balance! Maintain your stance.',
        passed: true,
        severity: 'good',
      });
      score += 10;
    } else if (stanceBalance > 0.6) {
      feedback.push({
        rule: 'Stance Balance',
        message: 'Maintain your stance. Don\'t lean too far forward or back.',
        passed: false,
        severity: 'warning',
      });
      score += stanceBalance * 10;
      passed = false;
    } else {
      feedback.push({
        rule: 'Stance Balance',
        message: 'Adjust your balance. Keep shoulders aligned over hips.',
        passed: false,
        severity: 'error',
      });
      score += stanceBalance * 10;
      passed = false;
    }
  }

  // Rule 7: Wrist Alignment (10 points)
  if (wristAlignment === null || isNaN(wristAlignment) || !isFinite(wristAlignment)) {
    feedback.push({
      rule: 'Wrist Alignment',
      message: 'Cannot detect wrist alignment.',
      passed: false,
      severity: 'warning',
    });
  } else {
    if (wristAlignment > 0.9) {
      feedback.push({
        rule: 'Wrist Alignment',
        message: 'Perfect wrist alignment! Wrist is straight with forearm.',
        passed: true,
        severity: 'good',
      });
      score += 10;
    } else if (wristAlignment > 0.7) {
      feedback.push({
        rule: 'Wrist Alignment',
        message: 'Keep your wrist straight and aligned with your forearm.',
        passed: false,
        severity: 'warning',
      });
      score += wristAlignment * 10;
      passed = false;
    } else {
      feedback.push({
        rule: 'Wrist Alignment',
        message: 'Straighten your wrist. It should be in line with your forearm.',
        passed: false,
        severity: 'error',
      });
      score += wristAlignment * 10;
      passed = false;
    }
  }

  // Rule 8: Head Position (5 points)
  if (nose && punchingShoulder) {
    const headForward = Math.abs(nose.x - punchingShoulder.x);
    if (headForward < 30) {
      feedback.push({
        rule: 'Head Position',
        message: 'Good head position! Chin down, head protected.',
        passed: true,
        severity: 'good',
      });
      score += 5;
    } else {
      feedback.push({
        rule: 'Head Position',
        message: 'Keep your chin down and head protected. Don\'t lean too far forward.',
        passed: false,
        severity: 'warning',
      });
      score += Math.max(0, 5 - (headForward / 30) * 5);
      passed = false;
    }
  } else {
    feedback.push({
      rule: 'Head Position',
      message: 'Cannot detect head position.',
      passed: false,
      severity: 'warning',
    });
  }

  // Cap score at 100 and validate it's a number
  score = Math.min(100, Math.max(0, Math.round(score)));
  if (isNaN(score) || !isFinite(score)) {
    score = 0;
  }

  return {
    score,
    feedback,
    passed,
    punchingHand: hand,
    elbowAngle,
    kneeAngle: hand === 'left' ? leftKneeAngle : rightKneeAngle,
    guardHandUp: guardHand?.isUp ?? null,
    shoulderRotation,
    hipRotation,
    stanceBalance,
    wristAlignment,
  };
}

