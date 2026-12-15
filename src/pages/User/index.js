import { useContext } from "react";
import { Container } from "react-bootstrap";
import { Heading } from "@chakra-ui/react";
import UserTable from "../../components/UserTable"
import Loader from "../../components/Loader";
import { DataContext } from "../../components/Authentication/DataProvider";

// The people page reads the same transactions and profiles as the home page,
// so both show the same balances.
const User = () => {
    const { transactions, transactionsLoading, users } = useContext(DataContext);

    return (
        <Container>
            <Heading margin={'2%'}>Users</Heading>
            {transactionsLoading ? <Loader /> : (
                <UserTable users={users} transactions={transactions} />
            )}
        </Container>
    );
};

export default User;
