// Feedback panel component for displaying evaluation results

import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { MessageSquare, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';
import type { JabEvaluation } from '../utils/jabRules';
import type { GuardEvaluation } from '../utils/guardRules';
import type { IdleEvaluation } from '../utils/idleRules';

type Evaluation = JabEvaluation | GuardEvaluation | IdleEvaluation;

interface FeedbackPanelProps {
  evaluation: Evaluation | null;
  actionType?: 'Jab' | 'Guard' | 'Nothing' | 'Idle';
}

export function FeedbackPanel({ evaluation, actionType = 'Jab' }: FeedbackPanelProps) {
  if (!evaluation) {
    return null;
  }

  // Get title based on action type
  const getTitle = () => {
    switch (actionType) {
      case 'Guard':
        return 'Guard Position Feedback';
      case 'Nothing':
      case 'Idle':
        return 'Idle Stance Feedback';
      default:
        return 'Jab Quality Feedback';
    }
  };

  // Get success message based on action type
  const getSuccessMessage = () => {
    switch (actionType) {
      case 'Guard':
        return 'Great Guard! All rules passed.';
      case 'Nothing':
      case 'Idle':
        return 'Good! Relaxed stance maintained.';
      default:
        return 'Great Jab! All rules passed.';
    }
  };

  // Determine overall status color
  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-400';
    if (score >= 60) return 'text-yellow-400';
    return 'text-red-400';
  };

  const getScoreBgColor = (score: number) => {
    if (score >= 80) return 'bg-green-500/20 border-green-500/30';
    if (score >= 60) return 'bg-yellow-500/20 border-yellow-500/30';
    return 'bg-red-500/20 border-red-500/30';
  };

  const getSeverityIcon = (severity: 'good' | 'warning' | 'error') => {
    switch (severity) {
      case 'good':
        return <CheckCircle2 className="w-4 h-4 text-green-400" />;
      case 'warning':
        return <AlertCircle className="w-4 h-4 text-yellow-400" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-400" />;
    }
  };

  const getSeverityTextColor = (severity: 'good' | 'warning' | 'error') => {
    switch (severity) {
      case 'good':
        return 'text-green-300';
      case 'warning':
        return 'text-yellow-300';
      case 'error':
        return 'text-red-300';
    }
  };

  return (
    <Card className="bg-slate-800 border-slate-700 text-white">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="text-blue-400" />
          {getTitle()}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Overall Score */}
        <div className={`rounded-lg p-4 border ${getScoreBgColor(evaluation.score)}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-300">Overall Score</span>
            <Badge
              className={`text-lg px-3 py-1 ${getScoreColor(evaluation.score)} bg-transparent border`}
            >
              {evaluation.score}%
            </Badge>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-2 mt-2">
            <div
              className={`h-2 rounded-full transition-all ${
                evaluation.score >= 80
                  ? 'bg-green-500'
                  : evaluation.score >= 60
                  ? 'bg-yellow-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${evaluation.score}%` }}
            />
          </div>
        </div>

        {/* Action-specific Info */}
        {'punchingHand' in evaluation && (
          <div className="text-sm text-slate-400">
            <span className="font-medium">Punching Hand: </span>
            <span className="text-white capitalize">{evaluation.punchingHand}</span>
            {'elbowAngle' in evaluation && evaluation.elbowAngle !== null && (
              <span className="ml-2">
                (Elbow Angle: {evaluation.elbowAngle.toFixed(0)}°)
              </span>
            )}
          </div>
        )}
        {('leftHandHeight' in evaluation || 'rightHandHeight' in evaluation) && (
          <div className="text-sm text-slate-400">
            <span className="font-medium">Hand Position: </span>
            {(() => {
              const guardOrIdle = evaluation as GuardEvaluation | IdleEvaluation;
              if (guardOrIdle.leftHandHeight !== null && guardOrIdle.rightHandHeight !== null) {
                return (
                  <span className="text-white">
                    Left: {guardOrIdle.leftHandHeight > 0 ? 'Up' : 'Down'} | 
                    Right: {guardOrIdle.rightHandHeight > 0 ? 'Up' : 'Down'}
                  </span>
                );
              }
              return null;
            })()}
          </div>
        )}

        {/* Feedback Messages */}
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-300 mb-2">Evaluation Details:</h4>
          {evaluation.feedback.map((item, index) => (
            <div
              key={index}
              className={`flex items-start gap-2 p-2 rounded border ${
                item.severity === 'good'
                  ? 'bg-green-500/10 border-green-500/20'
                  : item.severity === 'warning'
                  ? 'bg-yellow-500/10 border-yellow-500/20'
                  : 'bg-red-500/10 border-red-500/20'
              }`}
            >
              <div className="mt-0.5">{getSeverityIcon(item.severity)}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold text-slate-400">{item.rule}</span>
                  {item.passed && (
                    <Badge className="bg-green-500/20 text-green-400 text-xs px-1.5 py-0">
                      Passed
                    </Badge>
                  )}
                </div>
                <p className={`text-sm ${getSeverityTextColor(item.severity)}`}>
                  {item.message}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Overall Status */}
        <div className="pt-2 border-t border-slate-700">
          <div className="flex items-center gap-2">
            {evaluation.passed ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-green-400" />
                <span className="text-green-400 font-semibold">{getSuccessMessage()}</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-5 h-5 text-yellow-400" />
                <span className="text-yellow-400 font-semibold">
                  Needs improvement. Check feedback above.
                </span>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

