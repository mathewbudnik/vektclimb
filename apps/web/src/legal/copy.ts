// The privacy policy and terms, as plain sections. A real change to either needs a new TERMS_VERSION
// (packages/shared), which asks every player to agree again. Operator and contact set by the owner, 2026-11-28.

export type LegalSection = { head: string; body: string[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };

export const CONTACT = 'vektclimb@gmail.com';
const OPERATOR = 'Mathew Budnik';

export const PRIVACY: LegalDoc = {
  title: 'Privacy Policy',
  intro: `VEKT is a climbing game played on real gym walls. It is run by ${OPERATOR}. This page says what VEKT stores about you, why, who else touches it, and how to get it or delete it.`,
  sections: [
    {
      head: 'What VEKT stores',
      body: [
        'Your sign-in: your email address, the sign-in provider you used, and a record of each signed-in session. That record includes your IP address and browser.',
        'Your profile: the display name you pick and your birth year. We keep the year only, to check you are 18 or older. Your height and reach, if you add them.',
        'Your play: the climbs you log, flashes, grade and style votes, the walls and banners you win, your league weeks, XP, crews and reactions.',
        'What you make: comments, lists, spray wall problems, photos and videos you add, and any logbook you import.',
        'Your location, if you allow it: when you check in, mark a climb or log a send, VEKT asks your phone where it is, to confirm you are at the gym. That position (latitude, longitude and how accurate it was) is saved with the send. It is removed when you delete the send or your account.',
        'Your safety choices: who you blocked, what you reported, and your privacy setting.',
        'Notifications: if you turn push on, the address your browser or phone gives us to send pushes, plus your push settings.',
        'Error reports: if the app breaks, it sends us the error message, where in our code it happened, the screen you were on and whether you were on the website or the phone app, so we can fix it. No climbs, names or anything you typed.',
        'Your agreement to these terms: which version you agreed to and when.',
      ],
    },
    {
      head: 'Why',
      body: [
        'To run the game: show walls, score sends, run the weekly league and crews, and send the notifications you turned on.',
        'To keep territory fair: a send only takes a wall when VEKT can tell you were at the gym. That is the only thing your location is used for.',
        'To keep VEKT safe: enforce the 18+ rule, handle reports and blocks, and stop abuse such as spam sign-ins.',
        'We do not show ads, sell your data, or track you across other sites or apps.',
      ],
    },
    {
      head: 'Who can see what',
      body: [
        'Other players see your display name, the walls you hold and where you rank. Turn off “Show my name to everyone” in Settings, and strangers see “A climber” instead. Your crew still sees your name.',
        'Other climbers can see which climbs you sent, when, and whether you flashed them, along with your climbing stats, who you follow and who follows you. Turn on “Private account” in Settings, and only your crew and the people who already follow you see these. Everyone else sees only your name, and new followers can come only from your crew. Mark a session private, and that day’s sends stay hidden.',
        'People you block don’t see you on the social side of VEKT, and you don’t see them.',
        'Nobody sees your email, birth year, location or reports, except the VEKT operator when handling safety.',
      ],
    },
    {
      head: 'Who else handles it',
      body: [
        'Cloudflare hosts VEKT and its database.',
        'Google or Apple handles sign-in if you choose “Continue with Google” or “Sign in with Apple”. That company then knows you used VEKT.',
        'If you sign in by email, the sign-in email is sent through our email provider.',
        'Push notifications pass through your browser’s or phone’s push service, run by Apple, Google or Mozilla, which delivers them to your device.',
        'On the website, the typeface is loaded from Google Fonts, so Google sees your IP address when the page opens. The iPhone app does not do this.',
        'Wall and climb data comes from the gym’s setting tools. It is about the walls, not about you.',
      ],
    },
    {
      head: 'Cookies and your device',
      body: [
        'VEKT uses one cookie of its own, to keep you signed in. There are no advertising or analytics cookies.',
        'VEKT also keeps a few things on your device so it works smoothly: your gym, where you left the map, logs waiting to send when you’re offline, and which prompts you’ve already seen. They stay on your device. Clearing the site’s data in your browser removes them.',
      ],
    },
    {
      head: 'Apple Health',
      body: [
        'Only in the iPhone app, and only if you turn on “Save sessions to Apple Health” in Settings. It is off until you do.',
        'With it on, VEKT saves each gym session to Apple Health as a climbing workout. It reads your heart rate during a session to show it on that session’s page, and your climbing workouts so a session your Apple Watch already recorded isn’t saved twice.',
        'Your Health data stays on your phone. It is never sent to VEKT, never used for ads, and never shared. Turn it off in Settings any time; workouts already saved stay in Health, where you can delete them.',
      ],
    },
    {
      head: 'Your choices',
      body: [
        'Download: Settings → Your data → Download my data gives you your profile, your play and what you made as a file, including any saved locations. For the rest, such as your sign-in records, write to us.',
        'Delete: Settings → Your data → Delete account hides you at once. After 30 days your account and play history are deleted for good. Sign back in within the 30 days to restore it. Finished league results stay, shown as “A climber”.',
        'Notifications: switch each one off in Settings, or turn push off in your browser.',
        `Anything else, including a question or a request about your data: write to ${CONTACT}.`,
      ],
    },
    {
      head: 'Age',
      body: ['VEKT is for people 18 and older. If we learn an account belongs to someone younger, we delete it.'],
    },
    {
      head: 'Changes',
      body: [
        'If this policy changes in a way that matters, VEKT asks you to agree again before you keep playing. The date at the top shows the current version.',
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: 'Terms of Use',
  intro: `These terms are the deal between you and ${OPERATOR}, who runs VEKT. By using VEKT you agree to them and to the Privacy Policy.`,
  sections: [
    {
      head: 'Who can play',
      body: [
        'You must be 18 or older.',
        'One account per person. Keep your sign-in to yourself.',
      ],
    },
    {
      head: 'Play fair',
      body: [
        'Log only climbs you actually climbed, the way you climbed them.',
        'Don’t use scripts, bots or extra accounts to score, take walls or move up the league.',
        'The gym’s rules and staff come first. VEKT is a game on top of real climbing. Climbing is risky, and you climb at your own risk.',
      ],
    },
    {
      head: 'No tolerance for abuse',
      body: [
        'VEKT has zero tolerance for abusive content or behaviour. That includes harassment, threats, hate, sexual content, impersonation and spam, in names, crew names, comments or anything else you post.',
        'You can report anyone or anything from its ••• menu, and block anyone. A block is silent: they aren’t told.',
        'We review reports within 24 hours. Content that enough people report is hidden automatically until it’s reviewed.',
        'We may remove content, reset a name, or suspend or close an account that breaks these terms, with or without warning.',
      ],
    },
    {
      head: 'Your content',
      body: [
        'You own what you post. You let VEKT show it inside the game, to the people your privacy setting allows, for as long as it stays up.',
        'Deleting your account removes it, as the Privacy Policy describes.',
      ],
    },
    {
      head: 'The game itself',
      body: [
        'Wall, set and grade data comes from the gyms and can be wrong or late. Scores, walls, banners and league places are part of a game. They have no cash value and can be corrected.',
        'VEKT is provided as is. We work to keep it running, but we don’t promise it will always be available or free of mistakes. As far as the law allows, we are not liable for losses from using it.',
        'VEKT is free. If that ever changes for something you already have, you’ll be asked first.',
      ],
    },
    {
      head: 'Ending',
      body: [
        'You can stop and delete your account at any time from Settings.',
        'We can close VEKT or an account, as these terms describe.',
      ],
    },
    {
      head: 'Law and contact',
      body: [
        'These terms are governed by the laws of the State of Texas, USA.',
        'If these terms change in a way that matters, VEKT asks you to agree again before you keep playing.',
        `Questions or reports: ${CONTACT}.`,
      ],
    },
  ],
};
