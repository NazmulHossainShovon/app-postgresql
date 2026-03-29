import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import {
  findUserByGoogleId,
  findUserByEmail,
  createUser,
  linkGoogleAccount,
  findUserById,
} from "../db/queries/userQueries";

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: "/api/users/auth/google/callback",
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        // Check if user already exists with this Google ID
        let existingUser = await findUserByGoogleId(profile.id);

        if (existingUser) {
          return done(null, existingUser);
        }

        // Check if user exists with the same email
        const email = profile.emails?.[0]?.value;
        if (email) {
          existingUser = await findUserByEmail(email);
          if (existingUser) {
            // Link Google account to existing user
            const updated = await linkGoogleAccount(
              existingUser.id,
              profile.id,
              profile.photos?.[0]?.value,
            );
            return done(null, updated);
          }
        }

        // Create new user
        const newUser = await createUser({
          googleId: profile.id,
          name: profile.displayName || email?.split("@")[0] || "User",
          email: email ?? "",
          profileImage: profile.photos?.[0]?.value,
          authProvider: "google",
        });

        return done(null, newUser);
      } catch (error) {
        return done(error, undefined);
      }
    },
  ),
);

passport.serializeUser((user: any, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id: string, done) => {
  try {
    const user = await findUserById(id);
    done(null, user);
  } catch (error) {
    done(error, null);
  }
});

export default passport;
