export type JourneyOptionState = 'idle' | 'rightPicked' | 'wrongPicked' | 'rightShown' | 'dimmed';

/** How an option looks: idle while the question is open, then its result. */
export function optionState(answered: boolean, isPicked: boolean, isRight: boolean): JourneyOptionState {
    if (!answered) return 'idle';
    if (isPicked) return isRight ? 'rightPicked' : 'wrongPicked';
    return isRight ? 'rightShown' : 'dimmed';
}
