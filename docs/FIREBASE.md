# Setting up Firebase for the lobbies

The website stays static. Players' browsers talk straight to a Firebase Realtime Database, which holds the lobbies and the best times. You do this once, in the [Firebase console](https://console.firebase.google.com/), in the project you made. It works on the free Spark plan.

The console moves things around now and then. If a menu is not where it says here, use the search at the top.

## 1. Make the database
1. Open **Databases & Storage > Realtime Database** (it may still be under **Build**). Not *Firestore*, which is a different product.
2. **Create database**. For the location choose **Belgium (europe-west1)** if it is offered. It cannot be changed later.
3. Choose **locked mode**, then **Enable**.

## 2. Put the rules in
1. In Realtime Database, open the **Rules** tab.
2. Delete what is there, paste all of [`firebase/database.rules.json`](../firebase/database.rules.json), and press **Publish**.

The rules let people into a lobby only by its code, let them write only their own name and time, and let only the leader change the battery.

## 3. Allow anonymous sign-in
1. Open **Security > Authentication** (or **Build > Authentication**) and press **Get started** if it is there.
2. In the **Sign-in method** tab choose **Anonymous**, switch it on, and **Save**.

Players never see a login. It only gives each browser an id, so that the rules can tell people apart.

## 4. Get the config
1. Open **Settings** (the gear) **> General** and scroll to **Your apps**.
2. Press the web icon **</>**, give it a name such as `drone sim`, and **Register app**. Leave Firebase Hosting unticked.
3. Copy the `firebaseConfig = { ... }` part. Check that it has a `databaseURL` line. If not, copy the address at the top of the Realtime Database's **Data** tab and add it as `databaseURL`.
4. Paste it into `src/config/firebase.ts` in place of `null`:

```ts
export const FIREBASE: FirebaseOptions | null = {
  apiKey: '...', authDomain: '...', databaseURL: 'https://...', projectId: '...', appId: '...',
};
```

These values are meant to be public. The rules are what protect the data, so step 2 matters.

## 5. Try it
`npm run dev`, open Multiplayer in two different browsers (two tabs of the same browser count as one player), and make and join a lobby.

| Message in the sim | What to do |
|---|---|
| Anonymous sign-in is switched off | Step 3 |
| The database refused the lobby | Step 2: publish the rules |
| No answer while ... | Check `databaseURL` in step 4 |

## Good to know
- The free plan allows 100 people connected at once. Only people in a lobby count.
- Times are worked out in the player's browser, so someone who knows how could send a false one. The rules only refuse impossible values (under 1 second or over 10 minutes). Fine among friends, not for prizes.
- Old lobbies stay until you delete them: **Data** tab, `lobbies`, the bin icon. Each is a few hundred bytes.
- A lobby belongs to one version of the track. After the track changes, make a new lobby.
