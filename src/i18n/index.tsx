import { createContext, useCallback, useContext, useMemo, useState, ReactNode } from 'react';

/**
 * Minimal Odia/English i18n layer.
 *
 * Usage: const { t, lang, setLang } = useLang();
 * Strings are keyed by their English text. `t('Book')` returns the Odia
 * translation when the active language is 'od', otherwise the string itself.
 * Unknown keys always fall back to the English string, so partial coverage
 * is safe — a missing translation degrades to English, never breaks.
 */

export type Lang = 'en' | 'od';

const STORAGE_KEY = 'app_lang';

const OD: Record<string, string> = {
  // Bottom navigation / layout
  'Home': 'ହୋମ',
  'Nearby': 'ନିକଟରେ',
  'Explore': 'ଅନ୍ୱେଷଣ',
  'Bookings': 'ବୁକିଂ',
  'My Profile': 'ମୋ ପ୍ରୋଫାଇଲ',
  'Trusted Care Near You': 'ଆପଣଙ୍କ ପାଖରେ ବିଶ୍ୱସ୍ତ ସେବା',
  'Notifications': 'ବିଜ୍ଞପ୍ତି',
  'Offline Mode • Directory Cached': 'ଅଫଲାଇନ୍ ମୋଡ୍ • ତଥ୍ୟ ସଂରକ୍ଷିତ',
  'No Internet Connection': 'ଇଣ୍ଟରନେଟ୍ ସଂଯୋଗ ନାହିଁ',
  'Check your network — everything will refresh automatically once you are back online.': 'ଆପଣଙ୍କ ନେଟୱାର୍କ ଦେଖନ୍ତୁ — ଇଣ୍ଟରନେଟ୍ ଫେରିବା ପରେ ସବୁ ତଥ୍ୟ ଆପଣାଆପି ଅପଡେଟ୍ ହୋଇଯିବ।',
  'Back online': 'ଇଣ୍ଟରନେଟ୍ ଫେରିଗଲା',
  'Syncing the latest data…': 'ନୂଆ ତଥ୍ୟ ଲୋଡ୍ ହେଉଛି…',
  'Need help?': 'ସାହାଯ୍ୟ ଦରକାର?',
  'Help & Support': 'ସହାୟତା ଓ ସପୋର୍ଟ',
  'Edit Profile': 'ପ୍ରୋଫାଇଲ୍ ସମ୍ପାଦନ କରନ୍ତୁ',
  'Set Password': 'ପାସୱାର୍ଡ ସେଟ୍ କରନ୍ତୁ',
  'Talk to us — we will guide you': 'ଆମ ସହିତ କଥା ହୁଅନ୍ତୁ, ଆମେ ସାହାଯ୍ୟ କରିବା',
  'Call Us': 'କଲ୍ କରନ୍ତୁ',
  'WhatsApp': 'ୱାଟ୍ସଆପ୍',
  'Support contact is not configured yet.': 'ସହାୟତା ନମ୍ବର ଏପର୍ଯ୍ୟନ୍ତ ସେଟ୍ ହୋଇନାହିଁ।',
  'All systems clear. No records found.': 'ଏଠାକୁ କୌଣସି ବିଜ୍ଞପ୍ତି ନାହିଁ।',
  'Close': 'ବନ୍ଦ କରନ୍ତୁ',

  // Browse / cards
  'Search doctors, clinics, specialities...': 'ଡାକ୍ତର, କ୍ଲିନିକ୍, ସେବା ଖୋଜନ୍ତୁ...',
  'Search location, pincode...': 'ଅଞ୍ଚଳ କିମ୍ବା ପିନ୍ କୋଡ୍ ଖୋଜନ୍ତୁ...',
  'Caregiver Type': 'ସେବା ପ୍ରକାର',
  'View All': 'ସବୁ ଦେଖନ୍ତୁ',
  'Verified': 'ଯାଞ୍ଚିତ',
  'Not Verified': 'ଯାଞ୍ଚିତ ନୁହେଁ',
  'New': 'ନୂଆ',
  'Call': 'କଲ୍',
  'Schedule': 'ସମୟ ଦେଖନ୍ତୁ',
  'Top Rated Caregivers': 'ଭଲ ରେଟିଂ ପାଇଥିବା ସେବାଦାତା',
  'Available Now': 'ଏବେ ଉପଲବ୍ଧ',
  'No results found': 'କିଛି ମିଳିଲା ନାହିଁ',
  'Try a different search or category.': 'ଅନ୍ୟ କିଛି ଖୋଜି ଦେଖନ୍ତୁ।',
  'Load More': 'ଆଉ ଦେଖନ୍ତୁ',
  'Filters': 'ଫିଲ୍ଟର',
  'Sort': 'କ୍ରମ',
  'Apply': 'ଲାଗୁ କରନ୍ତୁ',
  'Reset': 'ରିସେଟ୍',
  'Open 24/7': '୨୪ ଘଣ୍ଟା ଖୋଲା',
  'Every Day': 'ପ୍ରତିଦିନ',
  'Closed': 'ବନ୍ଦ',
  'Schedule not published yet': 'ସମୟସୂଚୀ ଏପର୍ଯ୍ୟନ୍ତ ପ୍ରକାଶିତ ହୋଇନାହିଁ',
  'Booking': 'ବୁକିଂ',
  'Book via WhatsApp': 'WhatsApp ରେ ବୁକ୍ କରନ୍ତୁ',
  'Booking Condition': 'ବୁକିଂ ଶର୍ତ୍ତ',
  'Today': 'ଆଜି',
  'Tomorrow': 'ଆସନ୍ତାକାଲି',
  'Select Date *': 'ତାରିଖ ବାଛନ୍ତୁ *',
  'Select Time *': 'ସମୟ ବାଛନ୍ତୁ *',
  'Send Booking on WhatsApp': 'WhatsApp ରେ ବୁକିଂ ପଠାନ୍ତୁ',
  'No slots left for this day. Please pick another date.': 'ଏହି ଦିନ ପାଇଁ ଆଉ ସମୟ ନାହିଁ। ଅନ୍ୟ ତାରିଖ ବାଛନ୍ତୁ।',
  'rating': 'ରେଟିଂ',
  'ratings': 'ରେଟିଂ',
  'Booking is not available for this location right now.': 'ଏହି ସ୍ଥାନ ପାଇଁ ବୁକିଂ ଏବେ ଉପଲବ୍ଧ ନାହିଁ।',
  'Only users who have called or booked this caregiver can give a rating.': 'କେବଳ ଏହି ସେବାଦାତାଙ୍କୁ କଲ୍ କରିଥିବା କିମ୍ବା ବୁକ୍ କରିଥିବା ବ୍ୟବହାରକାରୀଙ୍କୁ ରେଟିଂ ଦେଇପାରିବେ।',
  'You cannot rate your own profile.': 'ଆପଣ ନିଜର ପ୍ରୋଫାଇଲ୍ ରେଟ୍ କରିପାରିବେ ନାହିଁ।',
  'Your rating is pending admin approval.': 'ଆପଣଙ୍କ ରେଟିଂ ପ୍ରଶାସକଙ୍କ ଅନୁମୋଦନ ଅପେକ୍ଷାରେ ଅଛି।',
  'Thank you! Your rating was saved and is pending admin approval.': 'ଧନ୍ୟବାଦ! ଆପଣଙ୍କ ରେଟିଂ ସଞ୍ଚିତ ହୋଇଛି ଏବଂ ପ୍ରଶାସକଙ୍କ ଅନୁମୋଦନ ଅପେକ୍ଷାରେ ଅଛି।',

  // Provider profile
  'Provider Not Found': 'ସେବାଦାତା ମିଳିଲା ନାହିଁ',
  'The requested provider profile could not be loaded.': 'ଏହି ସେବାଦାତାଙ୍କ ସୂଚନା ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।',
  'Return to Home': 'ହୋମକୁ ଫେରନ୍ତୁ',
  'Available Schedules & Booking': 'ଉପଲବ୍ଧ ସମୟ ଓ ବୁକିଂ',
  'Book': 'ବୁକ୍',
  'Book Appointment': 'ଅପଏଣ୍ଟମେଣ୍ଟ ବୁକ୍ କରନ୍ତୁ',
  'Your Name *': 'ଆପଣଙ୍କ ନାମ *',
  'Enter patient name': 'ରୋଗୀଙ୍କ ନାମ ଲେଖନ୍ତୁ',
  'Mobile Number *': 'ମୋବାଇଲ୍ ନମ୍ବର *',
  '10-digit mobile number': '୧୦ ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର',
  'Reason / Notes (Optional)': 'କାରଣ / ଟିପ୍ପଣୀ (ଇଚ୍ଛାଧୀନ)',
  'Briefly describe your visit...': 'ଆପଣଙ୍କ ସମସ୍ୟା ସଂକ୍ଷେପରେ ଲେଖନ୍ତୁ...',
  'Confirm Booking': 'ବୁକିଂ ନିଶ୍ଚିତ କରନ୍ତୁ',
  'Booking Confirmed!': 'ବୁକିଂ ନିଶ୍ଚିତ ହୋଇଛି!',
  'Provider': 'ସେବାଦାତା',
  'When': 'ସମୟ',
  'Patient': 'ରୋଗୀ',
  'Call Now': 'ଏବେ କଲ୍ କରନ୍ତୁ',
  'View My Bookings': 'ମୋ ବୁକିଂ ଦେଖନ୍ତୁ',
  'Done': 'ଠିକ୍ ଅଛି',
  'By Appointment': 'ଅପଏଣ୍ଟମେଣ୍ଟ ସହିତ',
  'Next Available Day': 'ପରବର୍ତ୍ତୀ ଉପଲବ୍ଧ ଦିନ',
  'Preferred Time': 'ପସନ୍ଦର ସମୟ',

  // My Bookings
  'My Bookings': 'ମୋ ବୁକିଂ',
  'All your appointments in one place': 'ଆପଣଙ୍କ ସବୁ ଅପଏଣ୍ଟମେଣ୍ଟ ଏକ ଜାଗାରେ',
  'Find your bookings': 'ଆପଣଙ୍କ ବୁକିଂ ଖୋଜନ୍ତୁ',
  'Enter the mobile number you booked with': 'ବୁକିଂ ସମୟରେ ଦିଆ ମୋବାଇଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ',
  'Show My Bookings': 'ବୁକିଂ ଦେଖାନ୍ତୁ',
  'Bookings for': 'ବୁକିଂ ଏହି ନମ୍ବର ପାଇଁ',
  'Change': 'ବଦଳାନ୍ତୁ',
  'No bookings found': 'କୌଣସି ବୁକିଂ ମିଳିଲା ନାହିଁ',
  'You have not booked any appointment with this number yet. Find a caregiver and tap Book.': 'ଏହି ନମ୍ବରରେ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ବୁକିଂ ନାହିଁ। ଜଣେ ସେବାଦାତା ଖୋଜି ବୁକ୍ କରନ୍ତୁ।',
  'Browse Caregivers': 'ସେବାଦାତା ଖୋଜନ୍ତୁ',
  'Confirmed': 'ନିଶ୍ଚିତ',
  'Waiting': 'ଅପେକ୍ଷାରେ',
  'Cancelled': 'ବାତିଲ',
  'Cancel': 'ବାତିଲ',
  'Yes': 'ହଁ',
  'No': 'ନା',
  'Booking cancelled.': 'ବୁକିଂ ବାତିଲ ହୋଇଗଲା।',
  'Could not cancel booking.': 'ବୁକିଂ ବାତିଲ ହୋଇପାରିଲା ନାହିଁ।',
  'Network error while cancelling.': 'ବାତିଲ କରିବାରେ ନେଟୱାର୍କ ସମସ୍ୟା।',
  'Please enter a valid 10-digit mobile number.': 'ଦୟାକରି ସଠିକ୍ ୧୦ ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ।',
  'Network error. Please check your connection and try again.': 'ନେଟୱାର୍କ ସମସ୍ୟା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
  'Caregiver': 'ସେବାଦାତା',

  // Login
  'Welcome Back': 'ସ୍ୱାଗତ',
  'Sign in with OTP or your mobile, WhatsApp, or email & password.': 'ମୋବାଇଲ୍ ନମ୍ବର ଦେଇ ଲଗ୍ ଇନ୍ କରନ୍ତୁ।',
  'Login with OTP': 'OTP ଦେଇ ଲଗ୍ ଇନ୍',
  'Mobile Number': 'ମୋବାଇଲ୍ ନମ୍ବର',
  'Enter your registered mobile number': 'ଆପଣଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ',
  'Send OTP': 'OTP ପଠାନ୍ତୁ',
  'Verify OTP': 'OTP ଯାଞ୍ଚ କରନ୍ତୁ',
  'Resend OTP': 'OTP ପୁଣି ପଠାନ୍ତୁ',
  'Enter the 6-digit OTP sent to your mobile.': 'ଆପଣଙ୍କ ମୋବାଇଲକୁ ପଠାଯାଇଥିବା ୬ ଅଙ୍କର OTP ଲେଖନ୍ତୁ।',
  'Please enter your mobile number.': 'ଦୟାକରି ମୋବାଇଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ।',
  'New user? Create an account': 'ନୂଆ ଉପଯୋଗକର୍ତ୍ତା? ଖାତା ଖୋଲନ୍ତୁ',
  'Join as Caregiver': 'ସେବାଦାତା ଭାବରେ ଯୋଗ ଦିଅନ୍ତୁ',
  'Password': 'ପାସୱାର୍ଡ',
  'Login': 'ଲଗ୍ ଇନ୍',
  'Sign Up': 'ଖାତା ଖୋଲନ୍ତୁ',

  // Common
  'Loading...': 'ଲୋଡ୍ ହେଉଛି...',
  'Retry': 'ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ',
  'Success': 'ସଫଳ ହେଲା',
  'Error': 'ତ୍ରୁଟି',
  'Something went wrong. Please try again.': 'କିଛି ସମସ୍ୟା ହେଲା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
  'Network error.': 'ନେଟୱାର୍କ ସମସ୍ୟା।',
  'Share': 'ସେୟାର',
  'Save': 'ସେଭ୍ କରନ୍ତୁ',
  'Back': 'ପଛକୁ',

  // Home / browse (reported by screens pass)
  'Hello': 'ନମସ୍କାର',
  'Guest': 'ଅତିଥି',
  'Find verified doctors, clinics, labs, and emergency care near you.': 'ଆପଣଙ୍କ ପାଖରେ ଯାଞ୍ଚିତ ଡାକ୍ତର, କ୍ଲିନିକ୍, ଲ୍ୟାବ୍ ଓ ଆପାତକାଳୀନ ସେବା ଖୋଜନ୍ତୁ।',
  'Tap a category to explore available providers': 'ସେବା ଦେଖିବା ପାଇଁ ଗୋଟିଏ ପ୍ରକାର ଉପରେ ଟାପ୍ କରନ୍ତୁ',
  'Top Caregivers in this area': 'ଏହି ଅଞ୍ଚଳର ଭଲ ସେବାଦାତା',
  'Top Caregivers in Odisha': 'ଓଡ଼ିଶାର ଭଲ ସେବାଦାତା',
  'caregiver': 'ସେବାଦାତା',
  'caregivers': 'ସେବାଦାତା',
  'found': 'ମିଳିଲା',
  'See All Nearby Caregivers': 'ପାଖର ସବୁ ସେବାଦାତା ଦେଖନ୍ତୁ',
  'No caregivers found in': 'ଏଠାରେ ସେବାଦାତା ମିଳିଲା ନାହିଁ',
  'Try switching to All Odisha or another area.': 'ସମ୍ପୂର୍ଣ୍ଣ ଓଡ଼ିଶା କିମ୍ବା ଅନ୍ୟ ଅଞ୍ଚଳ ଦେଖନ୍ତୁ।',
  'Show All Odisha Caregivers': 'ସମ୍ପୂର୍ଣ୍ଣ ଓଡ଼ିଶା ଦେଖନ୍ତୁ',
  'nearby': 'ପାଖରେ',
  'total': 'ମୋଟ',
  'listed': 'ତାଲିକାଭୁକ୍ତ',
  'Healthcare Professional': 'ସ୍ୱାସ୍ଥ୍ୟ ସେବକ',
  'km away': 'କିମି ଦୂରରେ',
  'You are': 'ଆପଣ',
  'Where do you want to book?': 'କେଉଁ ଠାରେ ବୁକ୍ କରିବେ?',
  'Location': 'ସ୍ଥାନ',
  'Relevant': 'ପ୍ରାସଙ୍ଗିକ',
  'Nearest first': 'ପ୍ରଥମେ ନିକଟତମ',
  'Rating low-high': 'ରେଟିଂ କମ୍-ଅଧିକ',
  'Rating high-low': 'ରେଟିଂ ଅଧିକ-କମ୍',
  'Sort results': 'ଫଳାଫଳ ସଜାନ୍ତୁ',
  'Looking for any other location? Choose location above.': 'ଅନ୍ୟ କୌଣସି ସ୍ଥାନ ଖୋଜୁଛନ୍ତି କି? ଉପରେ ସ୍ଥାନ ବାଛନ୍ତୁ।',
  'Near selected area': 'ବଛା ହୋଇଥିବା ଅଞ୍ଚଳ ପାଖରେ',
  'Odisha Network': 'ଓଡ଼ିଶା ନେଟୱାର୍କ',
  'Available': 'ଉପଲବ୍ଧ',
  'Providers Near You': 'ଆପଣଙ୍କ ପାଖରେ ସେବାଦାତା',
  'Searching...': 'ଖୋଜା ହେଉଛି...',
  'No providers found for': 'ପାଇଁ ସେବାଦାତା ମିଳିଲା ନାହିଁ',
  'Try changing your location or browsing all of Odisha.': 'ଅଞ୍ଚଳ ବଦଳାଇ କିମ୍ବା ସମ୍ପୂର୍ଣ୍ଣ ଓଡ଼ିଶା ଦେଖନ୍ତୁ।',
  'Show All Odisha': 'ସମ୍ପୂର୍ଣ୍ଣ ଓଡ଼ିଶା ଦେଖନ୍ତୁ',
  'Search': 'ଖୋଜନ୍ତୁ',
  'All': 'ସବୁ',
  'All Providers': 'ସବୁ ସେବାଦାତା',
  'result': 'ଫଳାଫଳ',
  'results': 'ଫଳାଫଳ',
  'No providers matched your filters in': 'ଫିଲ୍ଟର ସହିତ ସେବାଦାତା ମିଳିଲା ନାହିଁ',
  'At your location': 'ଆପଣଙ୍କ ଅଞ୍ଚଳରେ',
  'View Schedule': 'ସମୟ ଦେଖନ୍ତୁ',
  'All Odisha': 'ସମ୍ପୂର୍ଣ୍ଣ ଓଡ଼ିଶା',
  'Detecting location...': 'ଅଞ୍ଚଳ ଖୋଜା ହେଉଛି...',
  'Current GPS Location': 'ବର୍ତ୍ତମାନର ଅଞ୍ଚଳ',
  'Your Current Location': 'ବର୍ତ୍ତମାନର ଅଞ୍ଚଳ',
  'Selected Location': 'ବଛା ହୋଇଥିବା ଅଞ୍ଚଳ',

  // Provider profile extras (reported by screens pass)
  'Share Provider Profile': 'ସେବାଦାତା ପ୍ରୋଫାଇଲ ସେୟାର କରନ୍ତୁ',
  'Please sign in as a Beneficiary to rate this provider.': 'ରେଟିଂ ଦେବା ପାଇଁ ଦୟାକରି ଲଗ୍ ଇନ୍ କରନ୍ତୁ।',
  'Tap 1 to 5 stars to submit your rating.': 'ରେଟିଂ ଦେବା ପାଇଁ ୧ ରୁ ୫ ତାରା ଟାପ୍ କରନ୍ତୁ।',
  'Thank you! Your rating has been saved.': 'ଧନ୍ୟବାଦ! ଆପଣଙ୍କ ରେଟିଂ ସେଭ୍ ହୋଇଗଲା।',
  'Could not save rating.': 'ରେଟିଂ ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ।',
  'Network error while saving rating.': 'ରେଟିଂ ସେଭ୍ କରିବାରେ ନେଟୱାର୍କ ସମସ୍ୟା।',
  'Booked': 'ବୁକ୍ ହୋଇଗଲା',
  'successfully.': 'ସଫଳ ହେଲା।',
  'Booking failed.': 'ବୁକିଂ ହୋଇପାରିଲା ନାହିଁ।',
  'Network error while booking slot.': 'ବୁକିଂ କରିବାରେ ନେଟୱାର୍କ ସମସ୍ୟା।',
  'Could not load bookings.': 'ବୁକିଂ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।',
  'Schedule not published yet. Request a visit or call directly.': 'ସମୟ ତାଲିକା ଏପର୍ଯ୍ୟନ୍ତ ପ୍ରକାଶିତ ହୋଇନାହିଁ। କଲ୍ କରନ୍ତୁ।',
  'Request Appointment': 'ଅପଏଣ୍ଟମେଣ୍ଟ ମାଗନ୍ତୁ',
  'Ratings & Reviews': 'ରେଟିଂ ଓ ମତାମତ',
  'Show all reviews': 'ସବୁ ମତାମତ ଦେଖନ୍ତୁ',
  'Show less': 'କମ୍ ଦେଖନ୍ତୁ',
  'Provider photo': 'ପ୍ରୋଫାଇଲ୍ ଫଟୋ',
  'No ratings yet': 'ଏପର୍ଯ୍ୟନ୍ତ ରେଟିଂ ନାହିଁ',
  'Rate this caregiver': 'ଏହି ସେବାଦାତାଙ୍କୁ ରେଟ୍ କରନ୍ତୁ',
  'Share your experience (optional)...': 'ଆପଣଙ୍କ ଅଭିଜ୍ଞତା ଲେଖନ୍ତୁ (ଇଚ୍ଛାଧୀନ)...',
  'Save Rating': 'ରେଟିଂ ସେଭ୍ କରନ୍ତୁ',
  'Location & Directions': 'ଅଞ୍ଚଳ ଓ ଦିଗଦର୍ଶନ',
  'Open Directions': 'ରାସ୍ତା ଦେଖନ୍ତୁ',
  'Exact location not shared': 'ସଠିକ୍ ଅଞ୍ଚଳ ସେୟାର ହୋଇନାହିଁ',
  'Direct Care Connection': 'ସିଧା ସଂପର୍କ',
  'Verified. Connect directly via call, WhatsApp, or schedule booking with no extra platform fee.': 'ଯାଞ୍ଚିତ। କଲ୍, ୱାଟ୍ସଆପ୍ କିମ୍ବା ବୁକିଂ ଦ୍ୱାରା ସିଧା ସଂପର୍କ କରନ୍ତୁ। କୌଣସି ଅତିରିକ୍ତ ଖର୍ଚ୍ଚ ନାହିଁ।',
  'Keep your phone nearby': 'ଆପଣଙ୍କ ଫୋନ୍ ପାଖରେ ରଖନ୍ତୁ',
  'You will get a call on this number. Find all your bookings anytime in': 'ଏହି ନମ୍ବରରେ କଲ୍ ଆସିବ। ଆପଣଙ୍କ ସବୁ ବୁକିଂ ଏଠାରେ ଦେଖନ୍ତୁ:',
  'Booking #': 'ବୁକିଂ #',

  // Splash / login / registration (reported by screens pass)
  'Taking longer than usual to connect. You can continue now.': 'ଅଧିକ ସମୟ ଲାଗୁଛି। ଆପଣ ଏବେ ଆଗକୁ ବଢ଼ିପାରିବେ।',
  'Preparing your care experience...': 'ଆପଣଙ୍କ ପାଇଁ ପ୍ରସ୍ତୁତ ହେଉଛି...',
  'Continue Now': 'ଏବେ ଆଗକୁ ବଢ଼ନ୍ତୁ',
  'Find trusted doctors, clinics & care near you': 'ଆପଣଙ୍କ ପାଖରେ ବିଶ୍ୱସ୍ତ ଡାକ୍ତର ଓ କ୍ଲିନିକ୍ ଖୋଜନ୍ତୁ',
  'Connecting you to healthcare across Odisha': 'ସମ୍ପୂର୍ଣ୍ଣ ଓଡ଼ିଶାରେ ସ୍ୱାସ୍ଥ୍ୟ ସେବା ସହିତ ଆପଣଙ୍କୁ ସଂଯୋଗ କରୁଛି',
  'Share App': 'ଆପ୍ ସେୟାର କରନ୍ତୁ',
  'Download': 'ଡାଉନଲୋଡ୍',
  "Odisha's trusted discovery platform for verified healthcare care providers.": 'ଯାଞ୍ଚିତ ସ୍ୱାସ୍ଥ୍ୟ ସେବା ପାଇଁ ଓଡ଼ିଶାର ବିଶ୍ୱସ୍ତ ପ୍ଲାଟଫର୍ମ।',
  'Global Broadcasts': 'ସାଧାରଣ ବିଜ୍ଞପ୍ତି',
  'Sign In': 'ଲଗ୍ ଇନ୍',
  'Mobile OTP': 'ମୋବାଇଲ୍ OTP',
  'Password Login': 'ପାସୱାର୍ଡ ଦେଇ',
  'Enter 10-digit mobile number': '୧୦ ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର ଲେଖନ୍ତୁ',
  'Enter 6-Digit OTP': '୬ ଅଙ୍କର OTP ଲେଖନ୍ତୁ',
  'Sent to': 'ପଠାଯାଇଛି',
  'Verify & Sign In': 'ଯାଞ୍ଚ କରି ଲଗ୍ ଇନ୍',
  'Change Number': 'ନମ୍ବର ବଦଳାନ୍ତୁ',
  'Resending…': 'ପୁଣି ପଠାଯାଉଛି...',
  'Mobile, WhatsApp, or Email': 'ମୋବାଇଲ୍, ୱାଟ୍ସଆପ୍ କିମ୍ବା ଇମେଲ୍',
  'Forgot Password?': 'ପାସୱାର୍ଡ ଭୁଲିଗଲେ?',
  'Enter your password': 'ପାସୱାର୍ଡ ଲେଖନ୍ତୁ',
  'Create an Account': 'ଖାତା ଖୋଲନ୍ତୁ',
  'Failed to send OTP.': 'OTP ପଠାଯାଇପାରିଲା ନାହିଁ।',
  'Signed in successfully.': 'ଲଗ୍ ଇନ୍ ସଫଳ ହେଲା।',
  'Verification code sent.': 'ଯାଞ୍ଚ କୋଡ୍ ପଠାଯାଇଛି।',
  'Could not find that account.': 'ଏହି ଖାତା ମିଳିଲା ନାହିଁ।',
  'Invalid OTP. Please check the code and try again.': 'OTP ଭୁଲ୍। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
  'Sign in failed. Please try again.': 'ଲଗ୍ ଇନ୍ ହୋଇପାରିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
  'Something went wrong. Please check your connection and try again.': 'କିଛି ସମସ୍ୟା ହେଲା। ନେଟୱାର୍କ ଦେଖି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
  'New to': 'ନୂଆ ଉପଯୋଗକର୍ତ୍ତା?',
  'Beneficiary': 'ରୋଗୀ / ପରିବାର',
  'For patients & families looking for doctors, clinics, and care.': 'ଡାକ୍ତର, କ୍ଲିନିକ୍ ଓ ସେବା ଖୋଜୁଥିବା ରୋଗୀ ଓ ପରିବାର ପାଇଁ।',
  'Caregiver / Provider': 'ସେବାଦାତା',
  'For doctors, nurses, clinics, labs, pharmacies & ambulances.': 'ଡାକ୍ତର, ନର୍ସ, କ୍ଲିନିକ୍, ଲ୍ୟାବ୍, ମେଡିସିନ୍ ଦୋକାନ ଓ ଆମ୍ବୁଲାନ୍ସ ପାଇଁ।',
  'Choose how you want to use': 'ଆପଣ କିପରି ବ୍ୟବହାର କରିବେ ବାଛନ୍ତୁ',
  'Reset Password': 'ପାସୱାର୍ଡ ରିସେଟ୍',
  'Send Verification Code': 'ଯାଞ୍ଚ କୋଡ୍ ପଠାନ୍ତୁ',
  'New Password': 'ନୂଆ ପାସୱାର୍ଡ',
  'Save New Password': 'ନୂଆ ପାସୱାର୍ଡ ସେଭ୍ କରନ୍ତୁ',
  'Back to Sign In': 'ଲଗ୍ ଇନକୁ ଫେରନ୍ତୁ',
  'Password updated! Please sign in.': 'ପାସୱାର୍ଡ ବଦଳିଗଲା! ଦୟାକରି ଲଗ୍ ଇନ୍ କରନ୍ତୁ।',
  'Registration completed.': 'ପଞ୍ଜୀକରଣ ସଫଳ ହେଲା।',
  'Complete Registration': 'ପଞ୍ଜୀକରଣ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ',
  'Personal Details': 'ବ୍ୟକ୍ତିଗତ ସୂଚନା',
  'First Name *': 'ପେହିଲା ନାମ *',
  'Last Name *': 'ଶେଷ ନାମ *',
  'Gender *': 'ଲିଙ୍ଗ *',
  'Email Address *': 'ଇମେଲ୍ *',
  'Location & Address': 'ଅଞ୍ଚଳ ଓ ଠିକଣା',
  'Pincode *': 'ପିନ୍ କୋଡ୍ *',
  'City / Village': 'ସହର / ଗାଆଁ',
  'District': 'ଜିଲ୍ଲା',
  'State': 'ରାଜ୍ୟ',
  'Full Residential Address *': 'ପୂରା ଠିକଣା *',
  'Submit Caregiver Application': 'ଆବେଦନ ପଠାନ୍ତୁ',
  'Detect Current Location': 'ବର୍ତ୍ତମାନର ଅଞ୍ଚଳ ଚିହ୍ନଟ କରନ୍ତୁ',
  'Latitude': 'ଅକ୍ଷାଂଶ',
  'Longitude': 'ଦ୍ରାଘିମା',
  'Weekly Availability': 'ସାପ୍ତାହିକ ଉପଲବ୍ଧତା',
  'Specialities': 'ବିଶେଷତ୍ୱ',
  'Qualifications & Specialities': 'ଶିକ୍ଷା ଓ ବିଶେଷତ୍ୱ',
  'Profession *': 'ପେଶା *',
  'Qualification *': 'ଶିକ୍ଷା *',
  'Experience *': 'ଅଭିଜ୍ଞତା *',
  'Profile Photo': 'ପ୍ରୋଫାଇଲ ଫୋଟୋ',
  'Date of Birth': 'ଜନ୍ମ ତାରିଖ',
  'Blood Group *': 'ରକ୍ତ ଗୋଷ୍ଠୀ *',
  'Title / Salutation *': 'ସମ୍ବୋଧନ *',
  'Mobile Verified': 'ମୋବାଇଲ୍ ଯାଞ୍ଚିତ',
  'Verify Mobile Number': 'ମୋବାଇଲ୍ ନମ୍ବର ଯାଞ୍ଚ କରନ୍ତୁ',
  'We will send a 6-digit verification code.': 'ଆମେ ୬ ଅଙ୍କର ଯାଞ୍ଚ କୋଡ୍ ପଠାଇବା।',
  'Send Verification OTP': 'ଯାଞ୍ଚ OTP ପଠାନ୍ତୁ',
  'Verification': 'ଯାଞ୍ଚ',
  'Enter Security Code': 'ଯାଞ୍ଚ କୋଡ୍ ଲେଖନ୍ତୁ',
  'Verify & Continue': 'ଯାଞ୍ଚ କରି ଆଗକୁ ବଢ଼ନ୍ତୁ',
  'Back to Login': 'ଲଗ୍ ଇନକୁ ଫେରନ୍ତୁ',
  'Create Account': 'ଖାତା ଖୋଲନ୍ତୁ',
};

function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'en' || saved === 'od') return saved;
  // Default to Odia when the device itself is set to Odia.
  const nav = (typeof navigator !== 'undefined' && navigator.language) || '';
  return nav.toLowerCase().startsWith('or') ? 'od' : 'en';
}

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  toggleLang: () => void;
  t: (english: string) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (s) => s,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next: Lang = prev === 'en' ? 'od' : 'en';
      localStorage.setItem(STORAGE_KEY, next);
      return next;
    });
  }, []);

  const t = useCallback(
    (english: string) => {
      if (!english) return english;
      if (lang === 'od') return OD[english] ?? english;
      return english;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, toggleLang, t }), [lang, setLang, toggleLang, t]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}
