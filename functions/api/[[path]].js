export const onRequest = ({ request, env }) => env.BOOKING.fetch(request);
